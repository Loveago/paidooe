import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAndSendPhoneOtp, isArkeselSmsVerificationActive } from "@/lib/arkesel";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const changePhoneSchema = z.object({
  userId: z.string().min(1),
  oldPhone: z.string().min(9),
  newPhone: z.string().min(9, "Enter a valid phone number").max(20),
});

function buildPhoneVariants(raw: string): string[] {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  const normalized = normalizeGhanaPhoneNumber(trimmed);
  const variants = new Set<string>([trimmed]);
  if (digits) variants.add(digits);
  if (normalized) {
    variants.add(normalized);
    if (normalized.startsWith("0") && normalized.length === 10) {
      variants.add("233" + normalized.slice(1));
      variants.add("+233" + normalized.slice(1));
    }
  }
  return Array.from(variants).filter(Boolean);
}

export async function POST(request: NextRequest) {
  try {
    const input = changePhoneSchema.parse(await request.json());

    const rl = rateLimit(`change-signup-phone:${input.userId}`, 5, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Too many attempts. Please wait a minute and try again.");
    }

    if (!(await isArkeselSmsVerificationActive())) {
      return apiError(400, "SMS verification is not currently enabled.");
    }

    const normalizedNew = normalizeGhanaPhoneNumber(input.newPhone);
    if (!isValidGhanaPhoneNumber(normalizedNew)) {
      return apiError(400, "Please enter a valid 10-digit Ghana phone number (e.g. 0551234567).");
    }

    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, phone: true, phoneVerified: true },
    });

    if (!user) return apiError(404, "Account not found.");
    if (user.phoneVerified) return apiError(400, "Phone number is already verified.");

    const oldVariants = buildPhoneVariants(input.oldPhone);
    if (user.phone && !oldVariants.includes(user.phone) && normalizeGhanaPhoneNumber(user.phone) !== normalizeGhanaPhoneNumber(input.oldPhone)) {
      return apiError(403, "Original phone number does not match this signup session.");
    }

    const newVariants = buildPhoneVariants(normalizedNew);
    const conflict = await prisma.user.findFirst({
      where: {
        id: { not: user.id },
        phone: { in: newVariants },
        status: { not: "PENDING_PAYMENT" },
      },
      select: { id: true },
    });
    if (conflict) {
      return apiError(409, "This phone number is already registered to another account.");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { phone: normalizedNew },
    });

    const smsRes = await createAndSendPhoneOtp({
      userId: user.id,
      phone: normalizedNew,
      purpose: "SIGNUP",
    });

    if (!smsRes.success) {
      return apiError(502, smsRes.error || "Failed to send SMS verification code to the new number.");
    }

    return NextResponse.json({
      success: true,
      phone: normalizedNew,
      message: "Phone number updated and a new verification code has been sent.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
