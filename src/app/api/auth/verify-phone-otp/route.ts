import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { verifyPhoneOtp } from "@/lib/arkesel";
import { rateLimit } from "@/lib/rate-limit";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const verifySchema = z.object({
  userId: z.string().min(1),
  phone: z.string().min(9),
  code: z.string().min(6, "Enter the 6-digit code").max(6, "Enter the 6-digit code"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const input = verifySchema.parse(body);

    const rl = rateLimit(`verify-phone:${input.userId}`, 10, 60_000);
    if (!rl.allowed) return apiError(429, "Too many attempts. Please wait a minute and try again.");

    const result = await verifyPhoneOtp({
      userId: input.userId,
      phone: input.phone,
      code: input.code,
      purpose: "SIGNUP",
    });

    if (!result.valid || !result.userId) {
      return apiError(400, result.error || "Invalid verification code.");
    }

    const existing = await prisma.user.findUnique({
      where: { id: result.userId },
      select: { status: true },
    });
    if (!existing) {
      return apiError(404, "Account not found.");
    }
    const nextStatus = existing.status === "PENDING_VERIFICATION" ? "ACTIVE" : existing.status;

    const user = await prisma.user.update({
      where: { id: result.userId },
      data: {
        phoneVerified: true,
        status: nextStatus,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        tokenVersion: true,
      },
    });

    if (user.status === "ACTIVE") {
      await createSession({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        tokenVersion: user.tokenVersion,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Phone number verified successfully!",
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
