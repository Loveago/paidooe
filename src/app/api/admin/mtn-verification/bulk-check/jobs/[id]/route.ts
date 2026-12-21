import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { refreshBulkCheckJobCounts } from "@/lib/topupgh-bulk-check";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    const job = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!job) {
      return NextResponse.json({ error: "Bulk check job not found" }, { status: 404 });
    }

    const pendingCount = await prisma.topUpGhBulkCheckItem.count({
      where: { jobId: id, status: "PENDING" },
    });

    return NextResponse.json({ job, pendingCount });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));

    const existing = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Bulk check job not found" }, { status: 404 });
    }

    const data: Record<string, any> = {};

    if (typeof body?.requestsPerMinute === "number" && Number.isFinite(body.requestsPerMinute)) {
      data.requestsPerMinute = Math.min(10, Math.max(1, Math.floor(body.requestsPerMinute)));
    }
    if (typeof body?.skipAlreadyAccepted === "boolean") {
      data.skipAlreadyAccepted = body.skipAlreadyAccepted;
    }

    const action = typeof body?.action === "string" ? body.action.toUpperCase() : "";
    if (action === "START" || action === "RESUME") {
      if (existing.status === "CANCELLED" || existing.status === "COMPLETED") {
        return NextResponse.json(
          { error: `Cannot start a ${existing.status} job.` },
          { status: 400 }
        );
      }
      data.status = "RUNNING";
      data.nextRunAt = new Date();
      data.lastError = null;
      if (!existing.startedAt) data.startedAt = new Date();
    } else if (action === "PAUSE") {
      data.status = "PAUSED";
    } else if (action === "CANCEL") {
      data.status = "CANCELLED";
      data.completedAt = new Date();
    } else if (action === "REFRESH") {
      const refreshed = await refreshBulkCheckJobCounts(id);
      return NextResponse.json({ job: refreshed });
    }

    const job = await prisma.topUpGhBulkCheckJob.update({
      where: { id },
      data,
    });

    return NextResponse.json({ job });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    const existing = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Bulk check job not found" }, { status: 404 });
    }

    // Cascade deletes all queued/checked TopUpGhBulkCheckItem rows to free Postgres space
    await prisma.topUpGhBulkCheckJob.delete({ where: { id } });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
