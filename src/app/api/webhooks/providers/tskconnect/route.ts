import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { changeOrderStatus } from "@/lib/orders";
import { recordOrderApiLog } from "@/lib/order-api-logs";
import { getProviderRoutingConfig, normalizePhoneLast9 } from "@/lib/provider-apis/router";
import { TskconnectClient, mapTskconnectStatus } from "@/lib/provider-apis/tskconnect";
import { parseOrderCode } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const rawBody = await request.text();
    let payload: any;
    try {
      payload = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const config = await getProviderRoutingConfig();
    const signatureHeader =
      request.headers.get("x-tskconnect-signature") ||
      request.headers.get("x-signature") ||
      request.headers.get("signature") ||
      "";
    const timestampHeader =
      request.headers.get("x-tskconnect-timestamp") ||
      request.headers.get("x-timestamp") ||
      "";

    const secret = (config.tskconnect.webhookSecret || process.env.TSKCONNECT_WEBHOOK_SECRET || "").trim();

    // Verify HMAC-SHA256 signature if secret is configured
    if (secret && signatureHeader) {
      const client = new TskconnectClient(config.tskconnect);
      const isValid = client.verifyWebhookSignature(rawBody, signatureHeader, timestampHeader, secret);
      if (!isValid) {
        console.warn(`[TskconnectWebhook] Signature verification failed for payload (sig: ${signatureHeader.slice(0, 16)}...)`);
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
      }
    }

    const event = (payload?.event || request.headers.get("x-tskconnect-event") || "").toLowerCase();
    const data = payload?.data || payload?.report || payload;

    // Handle TSK05 Not Received dispute replies (report.not_received.*)
    if (event.startsWith("report.not_received.")) {
      const reportPayload = payload?.report || data?.report || data || {};
      const internalOrderId = reportPayload?.internalOrderId || data?.internalOrderId;
      const orderEntryId = reportPayload?.orderEntryId ?? data?.orderEntryId;
      const extRef = reportPayload?.externalReference || data?.externalReference || payload?.reference;
      const rawOrderId = reportPayload?.orderId || data?.orderId || payload?.orderId;
      const phone = reportPayload?.number || reportPayload?.phoneNumber || data?.number || data?.phoneNumber;
      const remoteReportCode = reportPayload?.reportCode || reportPayload?.reportId || null;
      const remoteStatus = String(reportPayload?.status || data?.status || event.replace("report.not_received.", "")).toLowerCase();
      const rawAdminNotes = (reportPayload?.adminNotes || data?.adminNotes || "").toString();
      const adminNotes = rawAdminNotes
        .replace(/\[CALLBACK_URL:[^\]]+\]/g, "")
        .replace(/\[CALLBACK_SECRET:[^\]]+\]/g, "")
        .replace(/\[PROVIDER_REPORT_ID:[^\]]+\]/g, "")
        .trim() || null;
      const evidenceUrl = (reportPayload?.evidenceUrl || reportPayload?.proofImageUrl || data?.evidenceUrl || "").toString().trim() || null;

      const lookupKeys = [internalOrderId, orderEntryId, extRef, rawOrderId].filter(Boolean).map(String);
      const numericFromEntry =
        orderEntryId !== undefined && orderEntryId !== null
          ? Number(String(orderEntryId).replace(/^API-/i, "").trim())
          : NaN;
      const numericFromCtTsk = (() => {
        for (const k of lookupKeys) {
          const m = k.match(/^CT-TSK-(\d+)$/i);
          if (m) return Number(m[1]);
        }
        return NaN;
      })();

      const orderOr: any[] = [];
      if (Number.isInteger(numericFromCtTsk) && numericFromCtTsk > 0) {
        orderOr.push({ id: numericFromCtTsk });
      }
      for (const k of lookupKeys) {
        const clean = k.replace(/^API-/i, "").trim();
        if (clean) {
          orderOr.push({ providerReference: `TSKCONNECT:${k}` });
          orderOr.push({ providerReference: `TSKCONNECT:${clean}` });
          orderOr.push({ providerReference: { startsWith: `TSKCONNECT:${clean}` } });
          orderOr.push({ externalReference: k });
        }
      }
      if (Number.isInteger(numericFromEntry) && numericFromEntry > 0) {
        orderOr.push({ providerReference: `TSKCONNECT:API-${numericFromEntry}` });
        orderOr.push({ providerReference: `TSKCONNECT:${numericFromEntry}` });
      }

      let matchedOrder = orderOr.length > 0
        ? await prisma.order.findFirst({ where: { OR: orderOr }, orderBy: { createdAt: "desc" } })
        : null;

      if (!matchedOrder && phone) {
        const last9 = normalizePhoneLast9(String(phone));
        if (last9) {
          matchedOrder = await prisma.order.findFirst({
            where: {
              phoneNumber: { contains: last9 },
              providerReference: { startsWith: "TSKCONNECT:" },
            },
            orderBy: { createdAt: "desc" },
          });
        }
      }

      if (!matchedOrder) {
        return NextResponse.json({
          success: true,
          event,
          matchedReport: false,
          reason: "No matching TSKCONNECT order found",
        });
      }

      // Find the matching DeliveryReport on this order
      let report = null;
      if (remoteReportCode) {
        report = await prisma.deliveryReport.findFirst({
          where: {
            orderId: matchedOrder.id,
            adminNote: { contains: String(remoteReportCode) },
          },
          orderBy: { createdAt: "desc" },
        });
      }
      if (!report) {
        report = await prisma.deliveryReport.findFirst({
          where: { orderId: matchedOrder.id },
          orderBy: { createdAt: "desc" },
        });
      }

      await recordOrderApiLog({
        orderId: matchedOrder.id,
        provider: "TSKCONNECT",
        action: `WEBHOOK_${event.toUpperCase().replace(/\./g, "_")}`,
        endpoint: "/api/webhooks/providers/tskconnect",
        method: "POST",
        requestPayload: payload,
        responsePayload: {
          success: true,
          matchedReportId: report?.id ?? null,
          remoteStatus,
          remoteReportCode,
        },
        statusCode: 200,
        success: true,
        providerReference: matchedOrder.providerReference,
        durationMs: Date.now() - startTime,
      });

      if (!report) {
        return NextResponse.json({
          success: true,
          event,
          matchedOrderId: matchedOrder.id,
          matchedReport: false,
        });
      }

      let nextStatus = report.status;
      let eventType = "RESPONSE_ADDED";
      let customerMsg = adminNotes || "An update has been received for your delivery report.";
      let isResolved = false;

      if (remoteStatus === "confirmed_sent") {
        nextStatus = "DELIVERED";
        eventType = "MARKED_DELIVERED";
        customerMsg = adminNotes || "Carrier confirmed the data bundle was delivered.";
      } else if (remoteStatus === "resolved") {
        nextStatus = "RESOLVED";
        eventType = "RESOLVED";
        isResolved = true;
        customerMsg = adminNotes || "Your delivery report has been resolved.";
      } else if (remoteStatus === "refunded") {
        nextStatus = "RESOLVED";
        eventType = "REFUND";
        isResolved = true;
        customerMsg = adminNotes || "Your delivery report has been resolved with a refund.";
      } else if (remoteStatus === "cancelled" || remoteStatus === "rejected") {
        nextStatus = "REJECTED";
        eventType = "REJECTED";
        isResolved = true;
        customerMsg = adminNotes || "Your delivery report was closed after investigation.";
      } else if (remoteStatus === "pending_resolution") {
        if (report.status === "OPEN" || report.status === "UNDER_REVIEW") {
          nextStatus = "INVESTIGATING";
        }
        eventType = "INVESTIGATION_STARTED";
      }

      const noteParts = [
        `[TSK05 NR ${remoteStatus.toUpperCase()}${remoteReportCode ? ` (${remoteReportCode})` : ""}]`,
        adminNotes ? adminNotes : "",
        evidenceUrl ? `Evidence: ${evidenceUrl}` : "",
      ].filter(Boolean);
      const nextAdminNote = report.adminNote
        ? `${report.adminNote}\n${noteParts.join(" — ")}`
        : noteParts.join(" — ");

      const inferredMime = (() => {
        if (!evidenceUrl) return null;
        const lower = evidenceUrl.split("?")[0].toLowerCase();
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        return "image/png";
      })();

      await prisma.deliveryReport.update({
        where: { id: report.id },
        data: {
          status: nextStatus,
          adminNote: nextAdminNote,
          ...(adminNotes ? { adminResponse: adminNotes } : {}),
          ...(evidenceUrl
            ? {
                proofImage: evidenceUrl,
                proofImageMime: inferredMime || "image/png",
                proofImageUploadedAt: new Date(),
                proofImageUploadedBy: "TSK05 Webhook",
              }
            : {}),
          respondedAt: new Date(),
          respondedBy: "TSK05 Webhook",
          ...(isResolved ? { resolvedAt: new Date(), resolvedBy: "TSK05 Webhook" } : {}),
          events: {
            create: {
              type: eventType,
              message: evidenceUrl ? `${customerMsg} (Proof available)` : customerMsg,
              actorLabel: "Fulfillment Desk",
            },
          },
        },
      });

      if (remoteStatus !== "pending_resolution") {
        await prisma.notification.create({
          data: {
            userId: report.userId,
            type: remoteStatus === "confirmed_sent" || remoteStatus === "resolved" ? "SUCCESS" : "INFO",
            title: `Delivery Report Update (${report.seq ? `NR-${String(report.seq).padStart(5, "0")}` : "NR"})`,
            message: customerMsg,
            link: "/dashboard/not-received",
            read: false,
          },
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        event,
        matchedOrderId: matchedOrder.id,
        matchedReportId: report.id,
        remoteStatus,
        updatedStatus: nextStatus,
      });
    }

    const orderId = data?.orderId || payload?.orderId;
    const reference = data?.reference || payload?.reference || data?.externalReference;
    const batchCode = data?.batchCode || payload?.batchCode;
    const phoneNumber = data?.phoneNumber || data?.recipient || data?.number;
    const rawStatus = data?.status || event;
    const failureReason = data?.failureReason || data?.error?.message || data?.error;

    // Search for the matching Order in our database
    let orders: any[] = [];
    const searchKeys = [orderId, reference, batchCode].filter(Boolean).map(String);

    if (searchKeys.length > 0) {
      orders = await prisma.order.findMany({
        where: {
          OR: [
            ...searchKeys.map((k) => ({ providerReference: `TSKCONNECT:${k}` })),
            ...searchKeys.map((k) => ({ providerReference: { startsWith: `TSKCONNECT:${k}` } })),
            ...searchKeys.map((k) => ({ providerReference: { contains: k } })),
            ...searchKeys.map((k) => ({ externalReference: k })),
            ...searchKeys
              .map((k) => parseOrderCode(k))
              .filter((id): id is number => typeof id === "number" && id > 0)
              .map((id) => ({ id })),
          ],
        },
      });
    }

    // Fallback: match by phone number if in PENDING/PROCESSING status
    if (orders.length === 0 && phoneNumber) {
      const last9 = normalizePhoneLast9(String(phoneNumber));
      if (last9) {
        orders = await prisma.order.findMany({
          where: {
            phoneNumber: { contains: last9 },
            status: { in: ["PENDING", "PROCESSING"] },
            providerReference: { startsWith: "TSKCONNECT" },
          },
          orderBy: { createdAt: "desc" },
          take: 5,
        });
      }
    }

    const targetStatus = mapTskconnectStatus(rawStatus);

    let updatedCount = 0;
    for (const ord of orders) {
      if (ord.status !== targetStatus && ["SUCCESS", "FAILED", "PROCESSING", "CANCELLED", "REFUNDED"].includes(targetStatus)) {
        const reason =
          targetStatus === "FAILED"
            ? failureReason || `Tskconnect marked order as failed (${rawStatus})`
            : `Tskconnect webhook: ${event || rawStatus}`;

        await changeOrderStatus(
          ord.id,
          targetStatus,
          reason,
          { id: "system", label: "Tskconnect Webhook" },
          { force: true }
        );
        updatedCount++;
      }

      // Record Order API Log
      await recordOrderApiLog({
        orderId: ord.id,
        provider: "TSKCONNECT",
        action: `WEBHOOK_${(event || "EVENT").toUpperCase().replace(/\./g, "_")}`,
        endpoint: "/api/webhooks/providers/tskconnect",
        method: "POST",
        requestPayload: payload,
        responsePayload: { success: true, targetStatus, event },
        statusCode: 200,
        success: true,
        providerReference: ord.providerReference || (orderId ? `TSKCONNECT:${orderId}` : null),
        durationMs: Date.now() - startTime,
      });
    }

    return NextResponse.json({
      success: true,
      event,
      matchedOrders: orders.length,
      updatedOrders: updatedCount,
      targetStatus,
    });
  } catch (err: any) {
    console.error("[TskconnectWebhook] Error handling webhook:", err);
    return NextResponse.json(
      { error: err?.message || "Webhook processing error" },
      { status: 500 }
    );
  }
}
