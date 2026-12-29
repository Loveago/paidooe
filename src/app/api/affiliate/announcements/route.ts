import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getAgentAnnouncement,
  saveAgentAnnouncement,
  getUplineAnnouncementForUser,
} from "@/lib/affiliate";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const scope = new URL(request.url).searchParams.get("scope");

    if (scope === "upline") {
      const announcement = await getUplineAnnouncementForUser(user.id);
      return NextResponse.json({ announcement });
    }

    const announcement = await getAgentAnnouncement(user.id);
    return NextResponse.json({ announcement });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));

    const enabled = Boolean(body?.enabled);
    const title = String(body?.title || "").trim();
    const message = String(body?.message || "").trim();
    const tone = ["info", "success", "warning", "danger"].includes(body?.tone)
      ? body.tone
      : "info";

    if (enabled && !title && !message) {
      return apiError(400, "Enter a title or message before enabling your announcement.");
    }

    const saved = await saveAgentAnnouncement(user.id, {
      enabled,
      title,
      message,
      tone,
    });

    return NextResponse.json({ success: true, announcement: saved });
  } catch (err) {
    return handleRouteError(err);
  }
}
