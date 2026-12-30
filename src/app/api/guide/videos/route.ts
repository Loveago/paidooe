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
    const nextVideo: GuideVideo = {
      id: crypto.randomUUID(),
      title,
      youtubeUrl,
      videoId,
      description,
      category,
      createdAt: new Date().toISOString(),
    };

    await saveGuideVideos([nextVideo, ...existing]);
    return NextResponse.json({ success: true, video: nextVideo });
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
