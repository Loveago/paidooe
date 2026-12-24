import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { normalizeOrderStatus } from "@/lib/types";
import {
  cancelRefundRequestByUser,
  createOrAutoApproveRefundRequest,
  isRefundButtonEnabled,
} from "@/lib/refund-requests";

/**
 * POST /api/orders/[id]/refund
 * Submits a refund request for an AWAITING_VERIFICATION order.
 * - If Refund Approval Mode is "auto": approves immediately, credits refund, reverses profits, sends email.
 * - If Refund Approval Mode is "manual": queues request for Admin approval.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!(await isRefundButtonEnabled())) {
      return apiError(403, "Refund requests are currently disabled by the administrator.");
    }
    const { id } = await params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return apiError(400, "Invalid order ID");
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        storefrontOrder: {
          select: { id: true, productCost: true, commission: true, seq: true },
        },
      },
    });

    if (!order) return apiError(404, "Order not found");
    if (order.userId !== user.id) {
      return apiError(403, "You can only request a refund for your own orders");
    }

    const normStatus = normalizeOrderStatus(order.status);
    if (normStatus !== "AWAITING_VERIFICATION") {
      return apiError(
        400,
        "Only orders with status 'Awaits Verification' can be refunded here."
      );
    }

    const isStorefront = order.source === "STOREFRONT" || Boolean(order.storefrontOrder);
    const refundAmountGHS = order.storefrontOrder
      ? order.storefrontOrder.productCost / 100
      : order.amount;

    const { mode, record } = await createOrAutoApproveRefundRequest({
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

    return NextResponse.json({
      ok: true,
      mode,
      request: record,
      isStorefront,
      refundedAmountGHS: refundAmountGHS,
      destination: isStorefront ? "STOREFRONT_PAYOUT" : "MAIN_WALLET",
      message:
        mode === "auto"
          ? isStorefront
            ? `Refund approved! GHS ${refundAmountGHS.toFixed(2)} (cost price) added to your Storefront Payout balance.`
            : `Refund approved! GHS ${refundAmountGHS.toFixed(2)} credited to your Main Wallet.`
          : "Refund request submitted and awaiting admin approval. You can cancel it anytime while pending.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * DELETE /api/orders/[id]/refund
 * Lets the customer cancel their own PENDING refund request.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return apiError(400, "Invalid order ID");
    }

    const cancelled = await cancelRefundRequestByUser(orderId, user.id);
    if (!cancelled) {
      return apiError(404, "No pending refund request found for this order");
    }

    return NextResponse.json({
      ok: true,
      request: cancelled,
      message: "Refund request cancelled.",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
