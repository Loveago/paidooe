import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAndSendPhoneOtp, isArkeselSmsVerificationActive } from "@/lib/arkesel";
import { rateLimit } from "@/lib/rate-limit";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const resendSchema = z.object({
  userId: z.string().min(1),
  phone: z.string().min(9),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const input = resendSchema.parse(body);

    const rl = rateLimit(`resend-phone:${input.userId}`, 3, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Please wait a moment before requesting another SMS code.");
    }

    if (!(await isArkeselSmsVerificationActive())) {
      return apiError(400, "SMS verification is not currently enabled.");
    }

    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, phone: true, phoneVerified: true },
    });

    if (!user) return apiError(404, "Account not found.");
    if (user.phoneVerified) return apiError(400, "Phone number is already verified.");

    const smsRes = await createAndSendPhoneOtp({
      userId: user.id,
      phone: user.phone || input.phone,
      purpose: "SIGNUP",
    });

    if (!smsRes.success) {
      return apiError(502, smsRes.error || "Failed to send SMS verification code.");
    }

    return NextResponse.json({
      success: true,
      message: "A new verification code has been sent to your phone.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
