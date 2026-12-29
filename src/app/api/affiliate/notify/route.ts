import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { sendNotificationToSubAgents } from "@/lib/affiliate";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));

    const title = String(body?.title || "").trim();
    const message = String(body?.message || "").trim();
    if (!title || !message) {
      return apiError(400, "Both title and message are required.");
    }

    const target = body?.target === "SELECTED" ? "SELECTED" : "ALL";
    const recipientIds = Array.isArray(body?.recipientIds) ? body.recipientIds : [];
    const type = ["INFO", "SUCCESS", "WARNING", "DANGER"].includes(body?.type)
      ? body.type
      : "INFO";

    const result = await sendNotificationToSubAgents(user.id, {
      title,
      message,
      type,
      target,
      recipientIds,
    });

    return NextResponse.json({ success: true, sent: result.sent });
  } catch (err: any) {
    if (err?.message?.includes("sub-agent") || err?.message?.includes("required")) {
      return apiError(400, err.message);
    }
    return handleRouteError(err);
  }
}
