import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requireActiveStorefront(user.id);

    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return apiError(400, "No image file provided.");
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return apiError(400, "Only PNG, JPG, WEBP, and GIF images are allowed.");
    }
    if (file.size > MAX_SIZE_BYTES) {
      return apiError(400, "Image must be 5MB or smaller.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadDir = path.join(process.cwd(), "uploads", "storefront-popups");
    await mkdir(uploadDir, { recursive: true });

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    await writeFile(path.join(uploadDir, filename), buffer);

    return NextResponse.json({
      success: true,
      url: `/api/storefront/popup-media/${filename}`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
