import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function getChatUploadDir(): string {
  return path.join(process.cwd(), "uploads", "chat");
}

export async function POST(request: NextRequest) {
  try {
    await requireUser();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return apiError(400, "No image file provided");
    }

    const ext = ALLOWED_TYPES[file.type.toLowerCase()];
    if (!ext) {
      return apiError(400, "Only JPG, PNG, WebP, or GIF images are allowed");
    }

    if (file.size > MAX_BYTES) {
      return apiError(400, "Image must be 5 MB or smaller");
    }

    const dir = getChatUploadDir();
    await mkdir(dir, { recursive: true });

    const filename = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${ext}`;
    const fullPath = path.join(dir, filename);
    const bytes = await file.arrayBuffer();
    await writeFile(fullPath, Buffer.from(bytes));

    return NextResponse.json({
      url: `/api/chat/media/${filename}`,
      filename,
      mime: file.type,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
