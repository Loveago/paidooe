import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validation";
import { getClientIp } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { handleRouteError } from "@/lib/api-helpers";
import { getSetting } from "@/lib/orders";
import { sendPasswordResetEmail } from "@/lib/email";
import { cleanDomain } from "@/lib/storefront-utils";
import { createAndSendPhoneOtp, isArkeselSmsVerificationActive } from "@/lib/arkesel";
import { normalizeSignupPhone } from "@/lib/validation";

const MAIN_DOMAIN = cleanDomain(process.env.MAIN_DOMAIN, "toppify.com");

function getCanonicalResetOrigin(request: NextRequest): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, "");
  }
  const rawHost = request.headers.get("host") || "";
  const isLocal = rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1");
  if (isLocal && process.env.NODE_ENV !== "production") {
    const proto = request.headers.get("x-forwarded-proto") || "http";
    return `${proto}://${rawHost}`;
  }
  return `https://${MAIN_DOMAIN}`;
}

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const rl = rateLimit(`forgot:${ip}`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ ok: true });
    }

    const body = await request.json();

    // SMS Password Recovery path
    if (body?.method === "sms") {
      if (!(await isArkeselSmsVerificationActive())) {
        return NextResponse.json(
          { error: "SMS password recovery is not currently enabled. Please use Email instead." },
          { status: 400 }
        );
      }

      const rawPhone = String(body?.phone || "");
      const phone = normalizeSignupPhone(rawPhone);
      if (!/^0\d{9}$/.test(phone)) {
        return NextResponse.json(
          { error: "Enter a valid 10-digit telephone number (e.g. 0575097872)." },
          { status: 400 }
        );
      }

      const smsUser = await prisma.user.findFirst({
        where: { phone },
        select: { id: true, email: true, status: true },
      });

      if (smsUser && smsUser.status === "ACTIVE") {
        await createAndSendPhoneOtp({
          userId: smsUser.id,
          phone,
          purpose: "PASSWORD_RESET",
        });
        await recordAudit({
          userId: smsUser.id,
          actorLabel: smsUser.email,
          action: "auth.forgot_password_sms",
          target: `user:${smsUser.id}`,
          ip,
        });
      }

      return NextResponse.json({
        ok: true,
        method: "sms",
        phone,
      });
    }

    const input = forgotPasswordSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });

    // Always respond ok to avoid account enumeration
    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({ ok: true });
    }

    const expiryMinutes = parseInt(await getSetting("password_reset_expiry_minutes", "60"), 10);
    const token = randomBytes(24).toString("hex");
    await prisma.passwordResetToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000),
      },
    });

    const origin = getCanonicalResetOrigin(request);
    const resetUrl = `${origin}/reset-password?token=${token}`;

    await sendPasswordResetEmail(
      user.email,
      user.name || "User",
      resetUrl,
      expiryMinutes
    );

    await recordAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "auth.forgot_password",
      target: `user:${user.id}`,
      ip,
    });

    // In non-production, also return resetPath for automated tests and dev convenience
    if (process.env.NODE_ENV !== "production") {
      return NextResponse.json({
        ok: true,
        resetPath: `/reset-password?token=${token}`,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
