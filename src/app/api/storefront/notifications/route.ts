import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getStorefrontPopupConfig,
  storefrontPopupKey,
  type StorefrontPopupConfig,
} from "@/lib/storefront-popup";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const popup = await getStorefrontPopupConfig(storefront.id);

    return NextResponse.json({
      notice: storefront.notice ?? "",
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
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));

    const notice =
      typeof body?.notice === "string" ? body.notice.trim().slice(0, 300) : undefined;

    if (notice !== undefined) {
      await prisma.storefront.update({
        where: { id: storefront.id },
        data: { notice: notice || null },
      });
    }

    let savedPopup: StorefrontPopupConfig | null = null;
    if (body?.popup && typeof body.popup === "object") {
      const p = body.popup;
      const enabled = Boolean(p.enabled);
      const title = String(p.title || "").trim().slice(0, 120);
      const message = String(p.message || "").trim().slice(0, 800);
      const rawImg = typeof p.imageUrl === "string" ? p.imageUrl.trim() : "";
      let imageUrl: string | null = null;
      if (rawImg) {
        if (
          rawImg.startsWith("https://") ||
          rawImg.startsWith("http://") ||
          rawImg.startsWith("/api/storefront/popup-media/")
        ) {
          imageUrl = rawImg.slice(0, 500);
        } else {
          return apiError(400, "Invalid image URL. Use an uploaded image or http(s) URL.");
        }
      }
      const buttonLabel = String(p.buttonLabel || "Got it").trim().slice(0, 40) || "Got it";
      const rawBtnUrl = String(p.buttonUrl || "").trim().slice(0, 300);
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

      savedPopup = {
        enabled,
        title,
        message,
        imageUrl,
        buttonLabel,
        buttonUrl,
        updatedAt: new Date().toISOString(),
      };

      const key = storefrontPopupKey(storefront.id);
      await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: JSON.stringify(savedPopup) },
        update: { value: JSON.stringify(savedPopup) },
      });
    }

    return NextResponse.json({
      success: true,
      notice: notice !== undefined ? notice : storefront.notice ?? "",
      popup: savedPopup,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
