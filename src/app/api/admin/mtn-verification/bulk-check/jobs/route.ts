import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { TOPUPGH_DEFAULT_REQUESTS_PER_MINUTE } from "@/lib/topupgh-bulk-check";

export async function GET() {
  try {
    await requireAdmin();

    const jobs = await prisma.topUpGhBulkCheckJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ jobs });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json().catch(() => ({}));

    const name = typeof body?.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 120)
      : `TopUpGH Bulk Check (${new Date().toISOString().slice(0, 10)})`;

    const rawRate = Number(body?.requestsPerMinute);
    const requestsPerMinute = Number.isFinite(rawRate)
      ? Math.min(10, Math.max(1, Math.floor(rawRate)))
      : TOPUPGH_DEFAULT_REQUESTS_PER_MINUTE;

    const skipAlreadyAccepted =
      typeof body?.skipAlreadyAccepted === "boolean" ? body.skipAlreadyAccepted : true;

    const job = await prisma.topUpGhBulkCheckJob.create({
      data: {
        name,
        status: "QUEUED",
        requestsPerMinute,
        skipAlreadyAccepted,
        createdBy: admin.email || admin.id,
      },
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
