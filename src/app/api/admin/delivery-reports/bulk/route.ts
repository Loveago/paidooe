import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { changeOrderStatus } from "@/lib/orders";
import { recordAudit } from "@/lib/audit";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const bulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
  status: z.enum([
    "UNDER_REVIEW",
    "INVESTIGATING",
    "CONFIRM_SENT",
    "RESOLVED",
    "REFUNDED",
    "REJECTED",
  ]),
  note: z.string().max(1000).optional().nullable(),
});

const EVENT_TYPE_MAP: Record<string, string> = {
  UNDER_REVIEW: "MARKED_UNDER_REVIEW",
  INVESTIGATING: "INVESTIGATION_STARTED",
  CONFIRM_SENT: "CONFIRM_SENT",
  RESOLVED: "RESOLVED",
  REFUNDED: "REFUNDED",
  REJECTED: "REJECTED",
};

const CLOSING_STATUSES = new Set(["CONFIRM_SENT", "RESOLVED", "REFUNDED", "REJECTED"]);

export async function POST(request: NextRequest) {
  try {
    const actor = await requireStaff();
    const body = await request.json().catch(() => null);
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, "Invalid bulk update payload");
    }

    const { ids, status, note } = parsed.data;
    const cleanNote = note?.trim() || null;
    const isClosing = CLOSING_STATUSES.has(status);
    const now = new Date();
    const actorLabel = { id: actor.id, label: actor.email };

    const reports = await prisma.deliveryReport.findMany({
      where: { id: { in: ids } },
      select: { id: true, orderId: true, status: true },
    });

    if (reports.length === 0) {
      return apiError(404, "No matching reports found");
    }

    let updatedCount = 0;

    for (const report of reports) {
      // If closing as REFUNDED, also mark the underlying order FAILED so the wallet refund triggers safely
      if (status === "REFUNDED") {
        await changeOrderStatus(
          report.orderId,
          "FAILED",
          `Bulk report closed as refunded${cleanNote ? ` — ${cleanNote}` : ""}`,
          actorLabel,
          { force: true }
        ).catch(() => {
          // Order may already be cancelled/refunded — still update the ticket status
        });
      }

      const data: Record<string, unknown> = { status };
      if (isClosing) {
        data.resolvedAt = now;
        data.resolvedBy = actor.email;
      } else {
        data.resolvedAt = null;
        data.resolvedBy = null;
      }
      if (cleanNote) {
        data.adminNote = cleanNote;
      }

      await prisma.$transaction([
        prisma.deliveryReport.update({
          where: { id: report.id },
          data,
        }),
        prisma.deliveryReportEvent.create({
          data: {
            reportId: report.id,
            type: EVENT_TYPE_MAP[status] ?? status,
            message: cleanNote || `Bulk status updated to ${status.replaceAll("_", " ")}`,
            actorLabel: actor.email,
          },
        }),
      ]);

      updatedCount += 1;
    }

    await recordAudit({
      userId: actor.id,
      actorLabel: actor.email,
      action: "delivery_report.bulk_status_update",
      target: `delivery_reports:${reports.length}`,
      newValue: JSON.stringify({
        status,
        count: updatedCount,
        ids: reports.map((r) => r.id),
      }),
    });

    return NextResponse.json({ ok: true, updated: updatedCount, status });
  } catch (err) {
    return handleRouteError(err);
  }
}
