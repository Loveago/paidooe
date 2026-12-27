import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { changeOrderStatus } from "@/lib/orders";
import { mapTopUpGhStatus } from "@/lib/provider-apis/topupgh";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";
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
      const items: Array<{
        beneficiary_number?: string;
        _beneficiary_number?: string;
        final_status?: string;
        delivery_status?: string;
        status?: string;
      }> = Array.isArray(orderObj.items) ? orderObj.items : [];

      for (const order of matchingOrders) {
        const ordNorm = normalizeGhanaPhoneNumber(order.phoneNumber);
        const matchedItem = items.find(
          (item) => normalizeGhanaPhoneNumber(item.beneficiary_number || item._beneficiary_number || "") === ordNorm
        );
        const rawStatus =
          matchedItem?.final_status ||
          matchedItem?.delivery_status ||
          matchedItem?.status ||
          orderObj.final_status ||
          orderObj.delivery_status ||
          orderObj.status ||
          "";
        const mapped = mapTopUpGhStatus(rawStatus);

        const itemStatus = matchedItem?.delivery_status || matchedItem?.final_status || mapped;
        const batchInfo = orderObj.formatted_delivery_info || orderObj.delivery_info || "";
        const historyNote = batchInfo
          ? `TopUpGH item status: ${itemStatus} (${batchInfo})`
          : `TopUpGH item status: ${itemStatus}`;

        if (mapped !== order.status && ["SUCCESS", "FAILED", "PROCESSING", "CANCELLED", "REFUNDED"].includes(mapped)) {
          await changeOrderStatus(
            order.id,
            mapped,
            historyNote,
            { id: "system", label: "TopUpGH Webhook" },
            { force: true }
          );
        }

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
    } else if (event === "order.retry_queued") {
      // Mark as PROCESSING (retrying) — do NOT mark as failed yet
      const retryPhones = new Set(
        (Array.isArray(orderObj.msisdns) ? orderObj.msisdns : []).map((n: string) =>
          normalizeGhanaPhoneNumber(n)
        )
      );
      for (const order of matchingOrders) {
        const ordNorm = normalizeGhanaPhoneNumber(order.phoneNumber);
        if (retryPhones.size === 0 || retryPhones.has(ordNorm)) {
          if (order.status !== "SUCCESS" && order.status !== "PROCESSING") {
            await changeOrderStatus(
              order.id,
              "PROCESSING",
              `Retry queued (${orderObj.attempt || "retry"}) on TopUpGH`,
              { id: "system", label: "TopUpGH Webhook" },
              { force: true }
            );
          }
        }
      }
    } else if (event === "order.updated") {
      const retrying = Number(orderObj.retrying ?? 0);
      const delivered = Number(orderObj.delivered ?? 0);
      const failed = Number(orderObj.failed ?? 0);
      const total = Number(orderObj.totalBeneficiaries ?? 0);

      if (retrying === 0 && total > 0 && delivered === total) {
        for (const order of matchingOrders) {
          if (order.status !== "SUCCESS") {
            await changeOrderStatus(
              order.id,
              "SUCCESS",
              "All beneficiaries delivered on TopUpGH",
              { id: "system", label: "TopUpGH Webhook" },
              { force: true }
            );
          }
        }
      } else if (retrying === 0 && total > 0 && failed === total) {
        for (const order of matchingOrders) {
          if (order.status !== "FAILED") {
            await changeOrderStatus(
              order.id,
              "FAILED",
              "All beneficiaries failed on TopUpGH after retries",
              { id: "system", label: "TopUpGH Webhook" },
              { force: true }
            );
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("TopUpGH webhook error:", err);
    return NextResponse.json({ ok: false, error: err?.message || "Webhook error" }, { status: 500 });
  }
}
