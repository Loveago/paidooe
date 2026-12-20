import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPhoneOtp } from "@/lib/arkesel";
import { normalizeSignupPhone } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import { recordAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const resetSmsSchema = z
  .object({
    phone: z.string().transform((v) => normalizeSignupPhone(v)),
    code: z.string().min(6, "Enter the 6-digit code").max(6, "Enter the 6-digit code"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72, "Password is too long")
      .refine((v) => /[A-Z]/.test(v), "Password must contain at least one uppercase letter")
      .refine((v) => /[a-z]/.test(v), "Password must contain at least one lowercase letter"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const body = await request.json();
    const input = resetSmsSchema.parse(body);

    const rl = rateLimit(`reset-sms:${input.phone}:${ip}`, 8, 60_000);
    if (!rl.allowed) return apiError(429, "Too many attempts. Please try again later.");

    const verify = await verifyPhoneOtp({
      phone: input.phone,
      code: input.code,
      purpose: "PASSWORD_RESET",
    });

    if (!verify.valid || !verify.userId) {
      return apiError(400, verify.error || "Invalid or expired reset code.");
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const updated = await prisma.user.update({
      where: { id: verify.userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, email: true },
    });

    await recordAudit({
      userId: updated.id,
      actorLabel: updated.email,
      action: "auth.reset_password_sms",
      target: `user:${updated.id}`,
      ip,
    });

    return NextResponse.json({
      success: true,
      message: "Password reset successfully! You can now sign in.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
