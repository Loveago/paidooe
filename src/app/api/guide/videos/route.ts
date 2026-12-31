import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireUser, requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  extractYouTubeId,
  getGuideVideos,
  saveGuideVideos,
  type GuideVideo,
} from "@/lib/guide-videos";

export async function GET() {
  try {
    await requireUser();
    const videos = await getGuideVideos();
    return NextResponse.json({ videos });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const title = String(body?.title || "").trim().slice(0, 140);
    const youtubeUrl = String(body?.youtubeUrl || "").trim();
    const description = String(body?.description || "").trim().slice(0, 400);
    const category = String(body?.category || "General").trim().slice(0, 40) || "General";

    if (!title) return apiError(400, "Enter a video header/title.");
    const videoId = extractYouTubeId(youtubeUrl);
    if (!videoId) {
      return apiError(400, "Enter a valid YouTube video URL (watch, youtu.be, shorts, or embed link).");
    }

    const existing = await getGuideVideos();
    const rawOrder = body?.sortOrder;
    const sortOrder =
      rawOrder !== undefined && rawOrder !== "" && Number.isFinite(Number(rawOrder))
        ? Math.max(0, Math.floor(Number(rawOrder)))
        : existing.length + 1;

    const nextVideo: GuideVideo = {
      id: crypto.randomUUID(),
      title,
      youtubeUrl,
      videoId,
      description,
      category,
      sortOrder,
      createdAt: new Date().toISOString(),
    };

    const nextList = [...existing, nextVideo].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
    );
    await saveGuideVideos(nextList);
    return NextResponse.json({ success: true, video: nextVideo });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id) return apiError(400, "Video ID is required.");

    const existing = await getGuideVideos();
    const found = existing.find((v) => v.id === id);
    if (!found) return apiError(404, "Video guide not found.");

    const nextOrder =
      body?.sortOrder !== undefined && body?.sortOrder !== "" && Number.isFinite(Number(body.sortOrder))
        ? Math.max(0, Math.floor(Number(body.sortOrder)))
        : found.sortOrder;

    const updated = existing
      .map((v) =>
        v.id === id
          ? {
              ...v,
              sortOrder: nextOrder,
              ...(typeof body?.title === "string" && body.title.trim()
                ? { title: body.title.trim().slice(0, 140) }
                : {}),
              ...(typeof body?.category === "string" && body.category.trim()
                ? { category: body.category.trim().slice(0, 40) }
                : {}),
            }
          : v
      )
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));

    await saveGuideVideos(updated);
    return NextResponse.json({ success: true, videos: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id) return apiError(400, "Video ID is required.");

    const existing = await getGuideVideos();
    const next = existing.filter((v) => v.id !== id);
    await saveGuideVideos(next);
    return NextResponse.json({ success: true, removed: existing.length - next.length });
  } catch (err) {
    return handleRouteError(err);
  }
}
