import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordOrderApiLog } from "@/lib/order-api-logs";

/**
 * Webhook handler for TopUpGH Reseller API v1.4.0 events:
 * - delivery_status_updated
 * - order.retry_queued
 * - order.updated
 */
export async function POST(request: NextRequest) {
  try {
    const payload = await request.json().catch(() => null);
    if (!payload || !payload.event) {
      return NextResponse.json({ ok: false, error: "Invalid webhook payload" }, { status: 400 });
    }

    const event = String(payload.event);
    const orderObj = payload.order || payload.data || {};
    const rawOrderId = String(
      orderObj.retryOf ??
        orderObj.order_id ??
        orderObj.order_number ??
        orderObj.reference ??
        payload.retryOf ??
        payload.order_id ??
        payload.order_number ??
        payload.reference ??
        ""
    ).trim();
    if (!rawOrderId) {
      console.warn("[TopUpGH webhook] Missing order_id/reference:", JSON.stringify(payload).slice(0, 500));
      return NextResponse.json({ ok: true, ignored: "Missing order_id/reference" });
    }

    const providerRef = `TOPUPGH:${rawOrderId}`;
    const matchingOrders = await prisma.order.findMany({
      where: {
        OR: [{ providerReference: providerRef }, { externalReference: rawOrderId, provider: "TOPUPGH" }],
      },
      select: { id: true, phoneNumber: true, status: true },
    });

    if (matchingOrders.length === 0) {
      console.warn(`[TopUpGH webhook] No order found for ${providerRef} (event=${event})`);
      return NextResponse.json({ ok: true, ignored: `No order found for ${providerRef}` });
    }

    if (event === "delivery_status_updated") {
      // Log-only: do NOT mutate order status from TopUpGH webhooks because
      // their webhook can emit premature/false "Failed" item statuses.
      // Order status updates are handled solely by the background poller.
      for (const order of matchingOrders) {
        await recordOrderApiLog({
          orderId: order.id,
          provider: "TOPUPGH",
          action: "WEBHOOK",
          endpoint: "/api/webhooks/providers/topupgh",
          method: "POST",
          requestPayload: payload,
          statusCode: 200,
          success: true,
          providerReference: providerRef,
        });
      }
    } else if (event === "order.retry_queued" || event === "order.updated") {
      // Log-only: status transitions are handled by the background poller.
      for (const order of matchingOrders) {
        await recordOrderApiLog({
          orderId: order.id,
          provider: "TOPUPGH",
          action: "WEBHOOK",
          endpoint: "/api/webhooks/providers/topupgh",
          method: "POST",
          requestPayload: payload,
          statusCode: 200,
          success: true,
          providerReference: providerRef,
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("TopUpGH webhook error:", err);
    return NextResponse.json({ ok: false, error: err?.message || "Webhook error" }, { status: 500 });
  }
}
