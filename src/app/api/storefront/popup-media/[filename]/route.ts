import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

const SAFE_NAME = /^[0-9]+-[a-f0-9]+\.(png|jpg|jpeg|webp|gif)$/i;
const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!filename || !SAFE_NAME.test(filename)) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const filePath = path.join(process.cwd(), "uploads", "storefront-popups", filename);
    const data = await readFile(filePath);
    const ext = path.extname(filename).slice(1).toLowerCase();
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
