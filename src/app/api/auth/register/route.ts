import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validation";
import { createSession, getClientIp } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { handleRouteError, apiError, getRequestOrigin } from "@/lib/api-helpers";
import { getDefaultProfileId } from "@/lib/orders";
import { getSignupCodeMode, applySignupCodeInTx, validateSignupCode } from "@/lib/signup-codes";
import { isPaystackConfigured, initializeTransaction } from "@/lib/paystack";
import { ensureUserAffiliateCode } from "@/lib/affiliate";
import { isArkeselSmsVerificationActive, createAndSendPhoneOtp } from "@/lib/arkesel";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";
import { isDeletedAccountBlocked } from "@/lib/deleted-accounts";

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const userAgent = request.headers.get("user-agent") || undefined;
    const rl = rateLimit(`register:${ip}`, 5, 60_000);
    if (!rl.allowed) return apiError(429, "Too many attempts. Try again later.");

    const body = await request.json();
    const input = registerSchema.parse(body);

    const mode = await getSignupCodeMode();
    const isAgentRegistration = Boolean(input.isAgentRegistration);
    const effectiveCode = (input.signupCode?.trim() || input.ref?.trim() || "");
    const codeProvided = !!effectiveCode;
    const shouldEnforceCode = mode === "REQUIRED" || isAgentRegistration;
    const shouldProcessCode = mode !== "DISABLED" || isAgentRegistration;

    if (shouldEnforceCode && !codeProvided) {
      return apiError(
        400,
        isAgentRegistration
          ? "A valid referral code is required to create a subagent account"
          : "A valid signup code or affiliate invite code is required to register"
      );
    }

    let codeValidation: {
      valid: boolean;
      message?: string;
      code?: string;
      isAffiliate?: boolean;
      affiliateUserId?: string;
    } | null = null;

    if (codeProvided && shouldProcessCode) {
      codeValidation = await validateSignupCode(effectiveCode);
      if (!codeValidation.valid) {
        return apiError(400, codeValidation.message || "Invalid or expired signup code");
      }
    }

    const [regSetting, defaultRoleSetting, feeEnabledSetting, feeAmountSetting, feeDescSetting] =
      await Promise.all([
        prisma.systemSetting.findUnique({ where: { key: "allow_user_registration" } }),
        prisma.systemSetting.findUnique({ where: { key: "default_register_role" } }),
        prisma.systemSetting.findUnique({ where: { key: "signup_fee_enabled" } }),
        prisma.systemSetting.findUnique({ where: { key: "signup_fee_amount" } }),
        prisma.systemSetting.findUnique({ where: { key: "signup_fee_description" } }),
      ]);

    if (regSetting?.value === "false") {
      return apiError(403, "New user registration is currently closed by administrator.");
    }

    const assignedRole = defaultRoleSetting?.value === "RESELLER" ? "RESELLER" : "USER";
    const feeAmount = parseFloat(feeAmountSetting?.value || "0") || 0;
    const isFeeEnabled = feeEnabledSetting?.value === "true" && feeAmount > 0;

    if (isFeeEnabled) {
      if (!(await isPaystackConfigured())) {
        return apiError(
          503,
          "Registration fee is currently enabled but Paystack payment gateway is not configured. Please contact administrator."
        );
      }
    }

    const deletedBlock = await isDeletedAccountBlocked({
      email: input.email,
      phone: input.phone,
    });
    if (deletedBlock.blockedEmail) {
      return apiError(
        403,
        "This email address was associated with a deleted account and cannot be used to register again."
      );
    }
    if (deletedBlock.blockedPhone) {
      return apiError(
        403,
        "This phone number was associated with a deleted account and cannot be used to register again."
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: { signupCodeUsage: true },
    });

    if (existing && existing.status !== "PENDING_PAYMENT" && existing.status !== "PENDING_VERIFICATION") {
      return apiError(409, "An account with this email already exists");
    }

    const existingUsername = await prisma.user.findFirst({
      where: { username: { equals: input.username, mode: "insensitive" } },
      select: { id: true, status: true },
    });
    if (existingUsername && existingUsername.id !== existing?.id) {
      return apiError(409, "This username is already taken. Please choose another.");
    }

    const normalizedPhone = normalizeGhanaPhoneNumber(input.phone);
    const phoneDigits = input.phone.replace(/\D/g, "");
    const phoneVariants = Array.from(
      new Set(
        [
          input.phone.trim(),
          phoneDigits,
          normalizedPhone,
          normalizedPhone.startsWith("0") && normalizedPhone.length === 10
            ? `233${normalizedPhone.slice(1)}`
            : "",
          normalizedPhone.startsWith("0") && normalizedPhone.length === 10
            ? `+233${normalizedPhone.slice(1)}`
            : "",
        ].filter(Boolean)
      )
    );
    const existingPhone = await prisma.user.findFirst({
      where: {
        phone: { in: phoneVariants },
        status: { notIn: ["PENDING_PAYMENT", "PENDING_VERIFICATION"] },
      },
      select: { id: true },
    });
    if (existingPhone && existingPhone.id !== existing?.id) {
      return apiError(409, "This phone number is already registered to another account.");
    }

    const fullName = `${input.firstName} ${input.lastName}`.trim();
    const passwordHash = await bcrypt.hash(input.password, 10);
    const defaultProfileId = await getDefaultProfileId();

    // Check if registering via an affiliate referral link or affiliate signup code
    let referredById: string | null = null;
    if (codeValidation?.isAffiliate && codeValidation.affiliateUserId) {
      referredById = codeValidation.affiliateUserId;
    } else {
      const candidateAffiliate = (input.ref?.trim() || input.signupCode?.trim() || "");
      if (candidateAffiliate) {
        const parent = await prisma.user.findFirst({
          where: {
            affiliateCode: {
              equals: candidateAffiliate,
              mode: "insensitive",
            },
          },
          select: { id: true },
        });
        if (parent) {
          referredById = parent.id;
        }
      }
    }

    if (isFeeEnabled) {
      const { user, usedCode } = await prisma.$transaction(async (tx) => {
        let userRecord;
        if (existing && existing.status === "PENDING_PAYMENT") {
          userRecord = await tx.user.update({
            where: { id: existing.id },
            data: {
              name: fullName,
              firstName: input.firstName,
              lastName: input.lastName,
              username: input.username,
              phone: input.phone,
              whatsappNumber: input.whatsappNumber || null,
              passwordHash,
              pricingProfileId: defaultProfileId,
              role: assignedRole,
              ...(referredById ? { referredById } : {}),
            },
          });
        } else {
          userRecord = await tx.user.create({
            data: {
              name: fullName,
              firstName: input.firstName,
              lastName: input.lastName,
              username: input.username,
              email: input.email.toLowerCase(),
              phone: input.phone,
              whatsappNumber: input.whatsappNumber || null,
              passwordHash,
              role: assignedRole,
              status: "PENDING_PAYMENT",
              pricingProfileId: defaultProfileId,
              referredById,
            },
          });
        }

        await ensureUserAffiliateCode(userRecord.id, userRecord.name, tx);

        let codeResult: { signupCodeId?: string; code: string; isAffiliate?: boolean } | null = null;
        if (codeProvided && shouldProcessCode && !existing?.signupCodeUsage) {
          codeResult = await applySignupCodeInTx(tx, {
            rawCode: effectiveCode,
            userId: userRecord.id,
            ip,
            userAgent,
          });
        }

        return { user: userRecord, usedCode: codeResult };
      });

      const reference = `REG-${Date.now().toString(36).toUpperCase()}-${randomBytes(4)
        .toString("hex")
        .toUpperCase()}`;

      const walletTx = await prisma.walletTransaction.create({
        data: {
          userId: user.id,
          type: "SIGNUP_FEE",
          amount: feeAmount,
          status: "PENDING",
          reference,
          note: `Registration fee: ${feeDescSetting?.value || "Account Activation Fee"}`,
        },
      });

      const origin = getRequestOrigin(request);
      const callbackUrl = `${origin}/api/auth/register-fee/callback`;

      const authorization = await initializeTransaction({
        email: user.email,
        amountPesewas: Math.round(feeAmount * 100),
        reference,
        callbackUrl,
        metadata: {
          type: "SIGNUP_FEE",
          userId: user.id,
          email: user.email,
          walletTransactionId: walletTx.id,
        },
      });

      await recordAudit({
        userId: user.id,
        actorLabel: user.email,
        action: "auth.register_fee_initiated",
        target: `user:${user.id}`,
        newValue: JSON.stringify({
          amount: feeAmount,
          reference,
          role: user.role,
        }),
        ip,
        userAgent,
      });

      return NextResponse.json({
        requiresPayment: true,
        authorizationUrl: authorization.authorization_url,
        reference,
        amount: feeAmount,
        currency: "GHS",
        description: feeDescSetting?.value || "Account Activation Fee",
        message: "Account created. Redirecting to Paystack to complete activation fee payment.",
      });
    }

    // Perform registration and signup code usage inside a transaction
    const smsRequired = await isArkeselSmsVerificationActive();
    const { user, usedCode } = await prisma.$transaction(async (tx) => {
      const newUser =
        existing && existing.status === "PENDING_VERIFICATION"
          ? await tx.user.update({
              where: { id: existing.id },
              data: {
                name: fullName,
                firstName: input.firstName,
                lastName: input.lastName,
                username: input.username,
                phone: input.phone,
                whatsappNumber: input.whatsappNumber || null,
                phoneVerified: !smsRequired,
                passwordHash,
                role: assignedRole,
                status: smsRequired ? "PENDING_VERIFICATION" : "ACTIVE",
                pricingProfileId: defaultProfileId,
                ...(referredById ? { referredById } : {}),
              },
            })
          : await tx.user.create({
              data: {
                name: fullName,
                firstName: input.firstName,
                lastName: input.lastName,
                username: input.username,
                email: input.email.toLowerCase(),
                phone: input.phone,
                whatsappNumber: input.whatsappNumber || null,
                phoneVerified: !smsRequired,
                passwordHash,
                role: assignedRole,
                status: smsRequired ? "PENDING_VERIFICATION" : "ACTIVE",
                pricingProfileId: defaultProfileId,
                referredById,
              },
            });

      await ensureUserAffiliateCode(newUser.id, newUser.name, tx);

      let codeResult: { signupCodeId?: string; code: string; isAffiliate?: boolean } | null = null;
      if (codeProvided && shouldProcessCode && !existing?.signupCodeUsage) {
        codeResult = await applySignupCodeInTx(tx, {
          rawCode: effectiveCode,
          userId: newUser.id,
          ip,
          userAgent,
        });
      }

      return { user: newUser, usedCode: codeResult };
    });

    if (smsRequired) {
      const smsRes = await createAndSendPhoneOtp({
        userId: user.id,
        phone: input.phone,
        purpose: "SIGNUP",
      });
      if (!smsRes.success) {
        return apiError(502, smsRes.error || "Failed to send verification SMS. Please contact support.");
      }

      return NextResponse.json({
        requiresPhoneVerification: true,
        userId: user.id,
        phone: input.phone,
        message: "We sent a 6-digit verification code to your phone number.",
      });
    }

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
      action: "auth.register",
      target: `user:${user.id}`,
      newValue: JSON.stringify({
        role: user.role,
        signupCode: usedCode?.code ?? null,
      }),
      ip,
      userAgent,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        balance: user.balance,
        signupCode: usedCode?.code ?? null,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
