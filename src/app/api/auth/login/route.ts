import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { loginSchema, verifyOtpSchema, normalizeSignupPhone } from "@/lib/validation";
import { createSession, getClientIp } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { getSetting } from "@/lib/orders";
import { generateLoginOtp, verifyLoginOtp } from "@/lib/otp";
import { isArkeselSmsVerificationActive, createAndSendPhoneOtp } from "@/lib/arkesel";
import { sendLoginOtpEmail } from "@/lib/email";
import { cleanDomain } from "@/lib/storefront-utils";
import { AGENT_DOMAIN } from "@/lib/affiliate-level";

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const maxAttempts = parseInt(await getSetting("max_login_attempts", "5"), 10);
    const lockoutMins = parseInt(await getSetting("login_lockout_minutes", "15"), 10);
    const rl = rateLimit(`login:${ip}`, maxAttempts, lockoutMins * 60 * 1000);
    if (!rl.allowed) return apiError(429, `Too many login attempts. Try again in ${lockoutMins} minutes.`);

    const body = await request.json();

    const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
    const host = cleanDomain(rawHost, "");
    const configuredAgentDomain = cleanDomain(
      process.env.AGENT_DOMAIN || process.env.NEXT_PUBLIC_AGENT_DOMAIN,
      AGENT_DOMAIN
    );
    const isAgentPortal =
      body.portal === "agent" ||
      host === AGENT_DOMAIN ||
      (Boolean(configuredAgentDomain) && host === configuredAgentDomain);

    // Support direct OTP verification payload: { ticket, code }
    if (body.ticket && body.code) {
      const otpInput = verifyOtpSchema.parse(body);
      const result = await verifyLoginOtp(otpInput.ticket, otpInput.code);
      if (!result.valid || !result.userId) {
        return apiError(400, result.error || "Invalid or expired OTP code.");
      }

      const user = await prisma.user.findUnique({
        where: { id: result.userId },
      });

      if (!user || user.status !== "ACTIVE") {
        return apiError(403, "Account is disabled or not found.");
      }

      if (isAgentPortal && (user.role === "ADMIN" || user.role === "MANAGER")) {
        return apiError(403, "This account is not authorized to sign in on this partner portal.");
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await createSession({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        tokenVersion: user.tokenVersion,
      });

      await recordAudit({
        userId: user.id,
        actorLabel: user.email,
        action: "auth.login_otp_verified",
        target: `user:${user.id}`,
        ip,
        userAgent: request.headers.get("user-agent"),
      });

      return NextResponse.json({
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          balance: user.balance,
        },
      });
    }

    // Standard credential submission: { email (email, username, or phone), password }
    const input = loginSchema.parse(body);
    const identifier = input.email.trim();
    const lowerIdentifier = identifier.toLowerCase();
    const normalizedPhone = normalizeSignupPhone(identifier);

    let user = null;
    if (lowerIdentifier.includes("@")) {
      user = await prisma.user.findUnique({ where: { email: lowerIdentifier } });
    } else if (/^0\d{9}$/.test(normalizedPhone)) {
      user = await prisma.user.findFirst({ where: { phone: normalizedPhone } });
    } else {
      user = await prisma.user.findFirst({
        where: {
          OR: [{ username: lowerIdentifier }, { email: lowerIdentifier }],
        },
      });
    }

    if (!user) return apiError(401, "Invalid credentials");

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) return apiError(401, "Invalid credentials");

    if (user.status === "FROZEN") {
      return apiError(403, "Your account is frozen. Please contact administrator.");
    }
    if (user.status === "PENDING_PAYMENT") {
      return NextResponse.json(
        {
          error: "Your account is pending registration payment. Please complete payment to activate your account.",
          code: "ACCOUNT_PENDING_PAYMENT",
          email: user.email,
        },
        { status: 402 }
      );
    }
    const smsActive = await isArkeselSmsVerificationActive();
    const isAdmin = user.role === "ADMIN";
    const secretaryNoOtp = (await getSetting("secretary_login_without_otp", "false")) === "true";
    const isSecretaryExempt = user.role === "SECRETARY" && secretaryNoOtp;

    if (user.status === "PENDING_VERIFICATION" || (user.status === "ACTIVE" && !user.phoneVerified && !isAdmin && !isSecretaryExempt && smsActive)) {
      if (smsActive && user.phone) {
        const smsRes = await createAndSendPhoneOtp({
          userId: user.id,
          phone: user.phone,
          purpose: "SIGNUP",
        });
        if (!smsRes.success) {
          return apiError(502, smsRes.error || "Please verify your phone number. Failed to send OTP code.");
        }

        await recordAudit({
          userId: user.id,
          actorLabel: user.email,
          action: "auth.login_phone_otp_required",
          target: `user:${user.id}`,
          ip,
          userAgent: request.headers.get("user-agent"),
        });

        return NextResponse.json({
          requirePhoneOtp: true,
          userId: user.id,
          phone: user.phone,
        });
      }
      return apiError(403, "Your account is pending OTP verification. Please verify your phone number before signing in.");
    }
    if (user.status !== "ACTIVE") {
      return apiError(403, "This account has been disabled. Contact support.");
    }

    if (isAgentPortal && (user.role === "ADMIN" || user.role === "MANAGER")) {
      return apiError(403, "This account is not authorized to sign in on this partner portal.");
    }

    const loginPhoneOtpEnabled = (await getSetting("login_phone_otp_enabled", "false")) === "true";
    const loginOtpEnabled = (await getSetting("login_otp_enabled", "false")) === "true";

    if (
      loginPhoneOtpEnabled &&
      !isAdmin &&
      !isSecretaryExempt &&
      user.phone &&
      smsActive
    ) {
      await createAndSendPhoneOtp({
        userId: user.id,
        phone: user.phone,
        purpose: "SIGNUP",
      });

      await recordAudit({
        userId: user.id,
        actorLabel: user.email,
        action: "auth.login_phone_otp_dispatched",
        target: `user:${user.id}`,
        ip,
        userAgent: request.headers.get("user-agent"),
      });

      return NextResponse.json({
        requirePhoneOtp: true,
        userId: user.id,
        phone: user.phone,
      });
    }

    if (loginOtpEnabled && !isAdmin && !isSecretaryExempt) {
      const { code, ticket } = await generateLoginOtp(user.id, user.email);
      const emailRes = await sendLoginOtpEmail(user.email, user.name || "User", code, 10);
      if (!emailRes.success) {
        return apiError(
          500,
          emailRes.error || "Failed to dispatch verification code to your email. Please try again or contact support."
        );
      }

      await recordAudit({
        userId: user.id,
        actorLabel: user.email,
        action: "auth.login_otp_dispatched",
        target: `user:${user.id}`,
        ip,
        userAgent: request.headers.get("user-agent"),
      });

      return NextResponse.json({
        requireOtp: true,
        ticket,
        email: user.email,
        ...(process.env.NODE_ENV !== "production" ? { devOtp: code } : {}),
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await createSession({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    await recordAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "auth.login",
      target: `user:${user.id}`,
      ip,
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        balance: user.balance,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
