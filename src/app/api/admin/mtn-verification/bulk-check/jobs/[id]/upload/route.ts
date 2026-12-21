import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  extractNormalizedGhanaNumbers,
  TOPUPGH_UPLOAD_CHUNK_SIZE,
} from "@/lib/topupgh-bulk-check";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    const job = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!job) {
      return NextResponse.json({ error: "Bulk check job not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    let normalized: string[] = [];

    if (Array.isArray(body?.numbers)) {
      const seen = new Set<string>();
      for (const raw of body.numbers) {
        if (typeof raw !== "string") continue;
        const n = normalizeGhanaPhoneNumber(raw);
        if (isValidGhanaPhoneNumber(n)) seen.add(n);
      }
      normalized = Array.from(seen);
    } else if (typeof body?.rawText === "string") {
      normalized = extractNormalizedGhanaNumbers(body.rawText);
    } else {
      return NextResponse.json(
        { error: "Provide either 'numbers' array or 'rawText' string." },
        { status: 400 }
      );
    }

    if (normalized.length === 0) {
      return NextResponse.json({ inserted: 0, totalNumbers: job.totalNumbers, received: 0 });
    }

    if (normalized.length > TOPUPGH_UPLOAD_CHUNK_SIZE) {
      return NextResponse.json(
        { error: `Maximum ${TOPUPGH_UPLOAD_CHUNK_SIZE.toLocaleString()} numbers per upload chunk.` },
        { status: 400 }
      );
    }

    // Insert in sub-batches of 5,000 so Postgres statements stay snappy
    let inserted = 0;
    for (let i = 0; i < normalized.length; i += 5_000) {
      const slice = normalized.slice(i, i + 5_000);
      const res = await prisma.topUpGhBulkCheckItem.createMany({
        data: slice.map((num) => ({
          jobId: id,
          normalizedNumber: num,
          status: "PENDING",
        })),
        skipDuplicates: true,
      });
      inserted += res.count;
    }

    const totalNumbers = await prisma.topUpGhBulkCheckItem.count({
      where: { jobId: id },
    });

    await prisma.topUpGhBulkCheckJob.update({
      where: { id },
      data: { totalNumbers },
    });

    return NextResponse.json({
      received: normalized.length,
      inserted,
      duplicatesSkipped: normalized.length - inserted,
      totalNumbers,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
