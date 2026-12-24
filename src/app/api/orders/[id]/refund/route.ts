import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { changeOrderStatus } from "@/lib/orders";
import { normalizeOrderStatus } from "@/lib/types";
import { recordAudit } from "@/lib/audit";

/**
 * Allows a user/agent to request a self-service Cancel & Refund on their own
 * order while its status is AWAITING_VERIFICATION.
 *
 * Refund rules (handled atomically inside changeOrderStatus):
 * - Storefront order: credits the order's product cost (what the agent paid us)
 *   to the storefront owner's withdrawable Payout balance (StorefrontWallet),
 *   reverses storefront markup commission, reverses all agent/sub-agent affiliate
 *   commissions from their payout balances, and excludes admin profit.
 * - Ordinary (WEB / API) order: refunds order.amount to the user's Main Wallet,
 *   reverses any affiliate commissions, and excludes admin profit.
 */
export async function POST(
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
      return apiError(403, "You can only refund your own orders");
    }

    const normStatus = normalizeOrderStatus(order.status);
    if (normStatus !== "AWAITING_VERIFICATION") {
      return apiError(
        400,
        "Only orders with status 'Awaits Verification' can be refunded here."
      );
    }

    const isStorefront = order.source === "STOREFRONT" || Boolean(order.storefrontOrder);

    await changeOrderStatus(
      orderId,
      "CANCELLED",
      isStorefront
        ? "Order cancelled & refunded — product cost credited to storefront payout; all profits reversed."
        : "Order cancelled & refunded to main wallet; all profits reversed.",
      { id: user.id, label: user.email },
      { force: true }
    );

    const refundedAmountGHS = order.storefrontOrder
      ? order.storefrontOrder.productCost / 100
      : order.amount;

    await recordAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "order.self_refund",
      target: `order:${orderId}`,
      previousValue: order.status,
      newValue: JSON.stringify({
        status: "CANCELLED",
        isStorefront,
        refundedAmountGHS,
        destination: isStorefront ? "STOREFRONT_PAYOUT" : "MAIN_WALLET",
      }),
    });

    return NextResponse.json({
      ok: true,
      isStorefront,
      refundedAmountGHS,
      destination: isStorefront ? "STOREFRONT_PAYOUT" : "MAIN_WALLET",
      message: isStorefront
        ? `Refunded GHS ${refundedAmountGHS.toFixed(2)} (cost price) to your Storefront Payout balance. All associated profits have been reversed.`
        : `Refunded GHS ${refundedAmountGHS.toFixed(2)} to your Main Wallet. All associated profits have been reversed.`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
