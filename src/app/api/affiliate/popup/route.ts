import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getAgentPopup,
  saveAgentPopup,
  getUplinePopupForUser,
} from "@/lib/affiliate";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const scope = new URL(request.url).searchParams.get("scope");

    if (scope === "upline") {
      const popup = await getUplinePopupForUser(user.id);
      return NextResponse.json({ popup });
    }

    const popup = await getAgentPopup(user.id);
    return NextResponse.json({
      popup: popup ?? {
        enabled: false,
        title: "",
        message: "",
        imageUrl: null,
        buttonLabel: "Got it",
        buttonUrl: "",
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));

    const enabled = Boolean(body?.enabled);
    const title = String(body?.title || "").trim().slice(0, 120);
    const message = String(body?.message || "").trim().slice(0, 800);
    const rawImg = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";

    let imageUrl: string | null = null;
    if (rawImg) {
      if (
        rawImg.startsWith("https://") ||
        rawImg.startsWith("http://") ||
        rawImg.startsWith("/api/affiliate/popup-media/")
      ) {
        imageUrl = rawImg.slice(0, 500);
      } else {
        return apiError(400, "Invalid image URL. Use an uploaded image or http(s) URL.");
      }
    }

    const buttonLabel = String(body?.buttonLabel || "Got it").trim().slice(0, 40) || "Got it";
    const rawBtnUrl = String(body?.buttonUrl || "").trim().slice(0, 300);
    const buttonUrl =
      rawBtnUrl &&
      (rawBtnUrl.startsWith("https://") ||
        rawBtnUrl.startsWith("http://") ||
        rawBtnUrl.startsWith("/"))
        ? rawBtnUrl
        : "";

    if (enabled && !title && !message && !imageUrl) {
      return apiError(400, "Add a title, message, or image before enabling the pop-up.");
    }

    const saved = await saveAgentPopup(user.id, {
      enabled,
      title,
      message,
      imageUrl,
      buttonLabel,
      buttonUrl,
    });

    return NextResponse.json({ success: true, popup: saved });
  } catch (err) {
    return handleRouteError(err);
  }
}
