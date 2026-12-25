import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { isProviderLockRef } from "@/lib/provider-locks";

/**
 * Manually clears a stale dispatch lock (TOPUPGH_LOCK: / TSKCONNECT_LOCK:)
 * on a PENDING order so an admin can safely re-queue or export it after
 * verifying with the provider that it was not already accepted.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireStaff();
    const { id } = await params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return apiError(400, "Invalid order ID");
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true, providerReference: true },
    });
    if (!order) {
      return apiError(404, "Order not found");
    }
    if (order.status !== "PENDING") {
      return apiError(400, `Only PENDING orders can be unlocked (current status: ${order.status})`);
    }
    if (!isProviderLockRef(order.providerReference)) {
      return apiError(400, "This order does not have a stuck dispatch lock");
    }

    const previousRef = order.providerReference;

    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.order.updateMany({
        where: {
          id: orderId,
          status: "PENDING",
          providerReference: previousRef,
        },
        data: {
          providerReference: null,
          failureReason: `Lock cleared manually by ${actor.email}`,
        },
      });
      if (claim.count === 0) return null;

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: "PENDING",
          previousStatus: "PENDING",
          note: `Stale dispatch lock cleared manually (${previousRef})`,
          changedBy: actor.email,
        },
      });

      return true;
    });

    if (!updated) {
      return apiError(409, "Order state changed before lock could be cleared. Please refresh.");
    }

    await recordAudit({
      userId: actor.id,
      actorLabel: actor.email,
      action: "order.unlock_stale_lock",
      target: `order:${orderId}`,
      previousValue: JSON.stringify({ providerReference: previousRef }),
      newValue: JSON.stringify({ providerReference: null }),
    });

    return NextResponse.json({ ok: true, orderId, previousReference: previousRef });
  } catch (err) {
    return handleRouteError(err);
  }
}
