import { prisma } from "@/lib/prisma";

export const GUIDE_VIDEOS_KEY = "tutorial_video_guides";

export interface GuideVideo {
  id: string;
  title: string;
  youtubeUrl: string;
  videoId: string;
  description: string;
  category: string;
  sortOrder: number;
  createdAt: string;
}

/**
 * Extracts the 11-character YouTube video ID from standard watch, short, shorts, or embed URLs.
 */
export function extractYouTubeId(rawUrl: string): string | null {
  const url = String(rawUrl || "").trim();
  if (!url) return null;

  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0])) {
        const id = parts[1];
        return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function getGuideVideos(): Promise<GuideVideo[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: GUIDE_VIDEOS_KEY },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v) => v && typeof v.id === "string" && typeof v.videoId === "string")
      .map((v, idx) => ({
        id: String(v.id),
        title: String(v.title || "Video Guide").slice(0, 140),
        youtubeUrl: String(v.youtubeUrl || ""),
        videoId: String(v.videoId),
        description: String(v.description || "").slice(0, 400),
        category: String(v.category || "General").slice(0, 40),
        sortOrder:
          Number.isFinite(Number(v.sortOrder)) && Number(v.sortOrder) >= 0
            ? Math.floor(Number(v.sortOrder))
            : idx + 1,
        createdAt: String(v.createdAt || new Date().toISOString()),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function saveGuideVideos(videos: GuideVideo[]): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: GUIDE_VIDEOS_KEY },
    create: { key: GUIDE_VIDEOS_KEY, value: JSON.stringify(videos) },
    update: { value: JSON.stringify(videos) },
  });
}
