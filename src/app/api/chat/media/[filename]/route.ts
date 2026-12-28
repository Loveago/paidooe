import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { requireUser } from "@/lib/auth";
import { apiError } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    await requireUser();
    const { filename } = await params;

    // Prevent directory traversal
    if (!filename || !/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|gif)$/i.test(filename)) {
      return apiError(400, "Invalid filename");
    }

    const filePath = path.join(process.cwd(), "uploads", "chat", path.basename(filename));
    const buf = await readFile(filePath);
    const ext = filename.split(".").pop()?.toLowerCase() || "jpg";
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return apiError(404, "Image not found");
  }
}
