import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";

const ALLOWED_STATUSES = new Set(["ACCEPTED", "UNVERIFIED", "SKIPPED", "ERROR", "PENDING"]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const statusParam = (req.nextUrl.searchParams.get("status") || "ACCEPTED").toUpperCase();
    const format = (req.nextUrl.searchParams.get("format") || "txt").toLowerCase();

    if (!ALLOWED_STATUSES.has(statusParam)) {
      return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
    }

    const job = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!job) {
      return NextResponse.json({ error: "Bulk check job not found." }, { status: 404 });
    }

    const items = await prisma.topUpGhBulkCheckItem.findMany({
      where: { jobId: id, status: statusParam },
      select: { normalizedNumber: true, status: true, reason: true, checkedAt: true },
      orderBy: { normalizedNumber: "asc" },
    });

    const ext = format === "csv" ? "csv" : "txt";
    const filename = `topupgh-${statusParam.toLowerCase()}-${id.slice(-8)}.${ext}`;

    const content =
      ext === "csv"
        ? [
            "number,status,reason,checkedAt",
            ...items.map((i) =>
              [
                i.normalizedNumber,
                i.status,
                (i.reason || "").replace(/"/g, '""'),
                i.checkedAt ? i.checkedAt.toISOString() : "",
              ]
                .map((v) => `"${v}"`)
                .join(",")
            ),
          ].join("\n")
        : items.map((i) => i.normalizedNumber).join("\n");

    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": ext === "csv" ? "text/csv; charset=utf-8" : "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
