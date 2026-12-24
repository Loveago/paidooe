import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { normalizeOrderStatus } from "@/lib/types";
import {
  createOrAutoApproveRefundRequest,
  getPendingRefundOrderIdsForUser,
  isRefundButtonEnabled,
} from "@/lib/refund-requests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const [pendingOrderIds, buttonEnabled] = await Promise.all([
      getPendingRefundOrderIdsForUser(user.id),
      isRefundButtonEnabled(),
    ]);
    return NextResponse.json({ pendingOrderIds, buttonEnabled });
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * POST /api/orders/refund-requests
 * Allows a customer to submit bulk refund requests for their own AWAITING_VERIFICATION orders.
 * Respects Admin's Manual/Auto approval mode.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    if (!(await isRefundButtonEnabled())) {
      return apiError(403, "Refund requests are currently disabled by the administrator.");
    }
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body?.orderIds) ? body.orderIds : [];
    const orderIds: number[] = Array.from(
      new Set(
        rawIds
          .map((x: unknown) => Number(x))
          .filter((n: number) => Number.isInteger(n) && n > 0)
      )
    );

    if (orderIds.length === 0) {
      return apiError(400, "Select at least one order to refund");
    }

    const orders = await prisma.order.findMany({
      where: {
        id: { in: orderIds },
        userId: user.id,
      },
      include: {
        storefrontOrder: {
          select: { id: true, productCost: true, commission: true, seq: true },
        },
      },
    });

    if (orders.length === 0) {
      return apiError(404, "No eligible orders found");
    }

    let succeeded = 0;
    let lastMode: "manual" | "auto" = "manual";
    const errors: string[] = [];

    for (const order of orders) {
      if (normalizeOrderStatus(order.status) !== "AWAITING_VERIFICATION") {
        errors.push(`#${order.id}: Not in Awaits Verification status`);
        continue;
      }
      try {
        const isStorefront = order.source === "STOREFRONT" || Boolean(order.storefrontOrder);
        const refundAmountGHS = order.storefrontOrder
          ? order.storefrontOrder.productCost / 100
          : order.amount;

        const { mode } = await createOrAutoApproveRefundRequest({
          orderId: order.id,
          userId: user.id,
          userName: user.name || user.email,
          userEmail: user.email,
          phoneNumber: order.phoneNumber,
          network: order.network,
          gbAmount: order.gbAmount,
          orderAmount: order.amount,
          refundAmount: refundAmountGHS,
          isStorefront,
          storefrontCode: order.storefrontOrder
            ? `ST-${String(order.storefrontOrder.seq).padStart(5, "0")}`
            : null,
        });
        lastMode = mode;
        succeeded += 1;
      } catch (err) {
        errors.push(`#${order.id}: ${err instanceof Error ? err.message : "Failed"}`);
      }
    }

    return NextResponse.json({
      ok: succeeded > 0,
      mode: lastMode,
      succeeded,
      failed: errors.length,
      errors,
      message:
        lastMode === "auto"
          ? `${succeeded} order${succeeded === 1 ? "" : "s"} refunded and approved.`
          : `${succeeded} refund request${succeeded === 1 ? "" : "s"} submitted for admin approval.`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
