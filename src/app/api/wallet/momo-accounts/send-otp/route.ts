import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { rateLimit } from "@/lib/rate-limit";
import { createAndSendMomoOtp, normalizeMomoPhone } from "@/lib/saved-momo";

const schema = z.object({
  phoneNumber: z.string().min(9).max(20),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const { phoneNumber } = schema.parse(await request.json());

    const rl = rateLimit(`momo-otp:${user.id}`, 3, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Please wait a moment before requesting another OTP code.");
    }

    const phone = normalizeMomoPhone(phoneNumber);
    const res = await createAndSendMomoOtp(user.id, phone);
    if (!res.success) {
      return apiError(502, res.error || "Could not send verification OTP.");
    }

    return NextResponse.json({
      success: true,
      message: `A 6-digit OTP code has been sent to ${phone}.`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
