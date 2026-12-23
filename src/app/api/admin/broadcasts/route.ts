import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getAllBroadcastAds,
  saveAllBroadcastAds,
  buildBroadcastAd,
  type BroadcastFrequency,
} from "@/lib/broadcast-ads";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const ads = await getAllBroadcastAds();
    ads.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return NextResponse.json({ broadcasts: ads });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const title = String(body?.title || "").trim();
    const content = String(body?.content || "").trim();
    if (!title || !content) {
      return apiError(400, "Title and content are required.");
    }

    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : null;
    if (imageUrl && imageUrl.length > 2_500_000) {
      return apiError(400, "Image is too large. Please use a smaller image (under ~1.5 MB).");
    }

    const newAd = buildBroadcastAd({
      title,
      content,
      imageUrl,
      durationHours: Number(body?.durationHours) || 72,
      displayFrequency: body?.displayFrequency === "EVERY_VISIT" ? "EVERY_VISIT" : "ONCE",
      maxDisplayCount: Number(body?.maxDisplayCount) || 3,
      showAgentDashboard: Boolean(body?.showAgentDashboard),
      showAgentStore: Boolean(body?.showAgentStore),
      showSubAgentDashboard: Boolean(body?.showSubAgentDashboard),
      showSubAgentStore: Boolean(body?.showSubAgentStore),
      buttonLabel: typeof body?.buttonLabel === "string" ? body.buttonLabel : null,
      buttonUrl: typeof body?.buttonUrl === "string" ? body.buttonUrl : null,
      active: body?.active !== false,
    });

    const list = await getAllBroadcastAds();
    list.unshift(newAd);
    await saveAllBroadcastAds(list);

    return NextResponse.json({ broadcast: newAd }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const id = String(body?.id || "").trim();
    if (!id) return apiError(400, "Broadcast ID is required.");

    const list = await getAllBroadcastAds();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) return apiError(404, "Broadcast not found.");

    const current = list[idx];
    const imageUrl =
      body?.imageUrl === null
        ? null
        : typeof body?.imageUrl === "string"
        ? body.imageUrl.trim() || null
        : current.imageUrl;

    if (imageUrl && imageUrl.length > 2_500_000) {
      return apiError(400, "Image is too large. Please use a smaller image (under ~1.5 MB).");
    }

    const durationHours =
      body?.durationHours !== undefined
        ? Math.max(1, Math.min(8760, Math.floor(Number(body.durationHours) || current.durationHours)))
        : current.durationHours;

    const resetViews = Boolean(body?.resetViews);
    const shouldRefreshExpiry = body?.durationHours !== undefined || resetViews;
    const now = new Date();

    const updated = {
      ...current,
      title: typeof body?.title === "string" && body.title.trim() ? body.title.trim() : current.title,
      content: typeof body?.content === "string" && body.content.trim() ? body.content.trim() : current.content,
      imageUrl,
      durationHours,
      expiresAt: shouldRefreshExpiry
        ? new Date(now.getTime() + durationHours * 3600_000).toISOString()
        : current.expiresAt,
      displayFrequency: (
        body?.displayFrequency === "EVERY_VISIT" || body?.displayFrequency === "ONCE"
          ? body.displayFrequency
          : current.displayFrequency
      ) as BroadcastFrequency,
      maxDisplayCount:
        body?.maxDisplayCount !== undefined
          ? Math.max(1, Math.min(1000, Math.floor(Number(body.maxDisplayCount) || 1)))
          : current.maxDisplayCount,
      showAgentDashboard:
        typeof body?.showAgentDashboard === "boolean"
          ? body.showAgentDashboard
          : current.showAgentDashboard,
      showAgentStore:
        typeof body?.showAgentStore === "boolean" ? body.showAgentStore : current.showAgentStore,
      showSubAgentDashboard:
        typeof body?.showSubAgentDashboard === "boolean"
          ? body.showSubAgentDashboard
          : current.showSubAgentDashboard,
      showSubAgentStore:
        typeof body?.showSubAgentStore === "boolean"
          ? body.showSubAgentStore
          : current.showSubAgentStore,
      buttonLabel:
        body?.buttonLabel === null
          ? null
          : typeof body?.buttonLabel === "string"
          ? body.buttonLabel.trim() || null
          : current.buttonLabel,
      buttonUrl:
        body?.buttonUrl === null
          ? null
          : typeof body?.buttonUrl === "string"
          ? body.buttonUrl.trim() || null
          : current.buttonUrl,
      active: typeof body?.active === "boolean" ? body.active : current.active,
      viewsCount: resetViews ? 0 : current.viewsCount,
      resetVersion: resetViews ? (current.resetVersion || 1) + 1 : current.resetVersion || 1,
      updatedAt: now.toISOString(),
    };

    list[idx] = updated;
    await saveAllBroadcastAds(list);
    return NextResponse.json({ broadcast: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();
    const id = (request.nextUrl.searchParams.get("id") || "").trim();
    if (!id) return apiError(400, "Broadcast ID is required.");

    const list = await getAllBroadcastAds();
    const next = list.filter((a) => a.id !== id);
    await saveAllBroadcastAds(next);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
