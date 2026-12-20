import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { getArkeselConfig, sendArkeselSms } from "@/lib/arkesel";

const testSmsSchema = z.object({
  toPhone: z.string().min(9, "Enter a valid phone number"),
  apiKey: z.string().optional(),
  senderId: z.string().max(11, "Sender ID must be 11 characters or fewer").optional(),
});

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const input = testSmsSchema.parse(body);

    const cfg = await getArkeselConfig();
    const effectiveKey = input.apiKey?.trim() || cfg.apiKey;
    if (!effectiveKey) {
      return apiError(
        400,
        "No Arkesel API key is configured. Please enter your API key and save changes before testing."
      );
    }

    const res = await sendArkeselSms(
      {
        to: input.toPhone,
        message: "Toppify Arkesel SMS integration test: your SMS gateway is working properly!",
      },
      {
        apiKey: effectiveKey,
        senderId: input.senderId?.trim() || cfg.senderId || "Toppify",
      }
    );

    if (!res.success) {
      return apiError(400, res.error || "Failed to dispatch test SMS via Arkesel.");
    }

    return NextResponse.json({
      success: true,
      message: `Test SMS sent successfully to ${input.toPhone}.`,
      messageId: res.messageId,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
