import { prisma } from "@/lib/prisma";
import { changeOrderStatus } from "@/lib/orders";
import { sendEmail } from "@/lib/email";
import { orderCode } from "@/lib/utils";
import { recordAudit } from "@/lib/audit";

export type RefundRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED_BY_USER";

export type RefundApprovalMode = "manual" | "auto";

export interface RefundRequestRecord {
  id: string;
  orderId: number;
  userId: string;
  userName: string;
  userEmail: string;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  orderAmount: number; // GHS charged
  refundAmount: number; // GHS to refund (productCost for storefront, order.amount for ordinary)
  isStorefront: boolean;
  storefrontCode?: string | null;
  status: RefundRequestStatus;
  rejectionReason?: string | null;
  processedBy?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

const REQUESTS_KEY = "refund_requests_list";
const MODE_KEY = "refund_request_mode";
const BUTTON_ENABLED_KEY = "refund_button_enabled";

export async function isRefundButtonEnabled(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: BUTTON_ENABLED_KEY },
    select: { value: true },
  });
  return row?.value?.trim().toLowerCase() !== "false";
}

export async function setRefundButtonEnabled(enabled: boolean): Promise<boolean> {
  const val = enabled ? "true" : "false";
  await prisma.systemSetting.upsert({
    where: { key: BUTTON_ENABLED_KEY },
    update: { value: val },
    create: { key: BUTTON_ENABLED_KEY, value: val },
  });
  return enabled;
}

function parseList(raw: string | undefined | null): RefundRequestRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RefundRequestRecord[]) : [];
  } catch {
    return [];
  }
}

export async function getRefundRequestMode(): Promise<RefundApprovalMode> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: MODE_KEY },
    select: { value: true },
  });
  return row?.value?.trim().toLowerCase() === "auto" ? "auto" : "manual";
}

export async function setRefundRequestMode(mode: RefundApprovalMode): Promise<RefundApprovalMode> {
  const val: RefundApprovalMode = mode === "auto" ? "auto" : "manual";
  await prisma.systemSetting.upsert({
    where: { key: MODE_KEY },
    update: { value: val },
    create: { key: MODE_KEY, value: val },
  });
  return val;
}

export async function listRefundRequests(): Promise<RefundRequestRecord[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: REQUESTS_KEY },
    select: { value: true },
  });
  return parseList(row?.value).sort(
    (a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt)
  );
}

async function saveRefundRequests(list: RefundRequestRecord[]): Promise<void> {
  // Keep latest 1000 requests so the SystemSetting value stays compact
  const trimmed = list
    .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
    .slice(0, 1000);
  await prisma.systemSetting.upsert({
    where: { key: REQUESTS_KEY },
    update: { value: JSON.stringify(trimmed) },
    create: { key: REQUESTS_KEY, value: JSON.stringify(trimmed) },
  });
}

export async function getPendingRefundCount(): Promise<number> {
  const list = await listRefundRequests();
  return list.filter((r) => r.status === "PENDING").length;
}

export async function getPendingRefundOrderIdsForUser(userId: string): Promise<number[]> {
  const list = await listRefundRequests();
  return list
    .filter((r) => r.userId === userId && r.status === "PENDING")
    .map((r) => r.orderId);
}

export async function sendRefundApprovedEmail(req: RefundRequestRecord): Promise<void> {
  const dest = req.isStorefront ? "Storefront Payout balance" : "Main Wallet";
  const code = orderCode(req.orderId);
  try {
    await sendEmail({
      to: req.userEmail,
      toName: req.userName,
      subject: `Refund Approved — Order ${code}`,
      text: `Hi ${req.userName || "there"}, your refund request for order ${code} (${req.network} ${req.gbAmount}GB to ${req.phoneNumber}) has been approved. GHS ${req.refundAmount.toFixed(2)} has been credited to your ${dest}.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #059669; margin-top: 0;">Refund Approved</h2>
          <p>Hi ${req.userName || "there"},</p>
          <p>Your refund request for order <strong>${code}</strong> has been <strong>approved</strong>.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
            <tr><td style="padding: 6px 0; color: #64748b;">Order</td><td style="padding: 6px 0; font-weight: bold;">${code}</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;">Bundle</td><td style="padding: 6px 0;">${req.network} ${req.gbAmount}GB (${req.phoneNumber})</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;">Amount Refunded</td><td style="padding: 6px 0; font-weight: bold; color: #059669;">GHS ${req.refundAmount.toFixed(2)}</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;">Credited To</td><td style="padding: 6px 0;">${dest}</td></tr>
          </table>
          <p style="font-size: 12px; color: #64748b;">All associated profits/commissions from this order have been reversed accordingly.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send refund approved email:", err);
  }
}

export async function sendRefundRejectedEmail(
  req: RefundRequestRecord,
  reason?: string | null
): Promise<void> {
  const code = orderCode(req.orderId);
  const cleanReason = reason?.trim() || "";
  try {
    await sendEmail({
      to: req.userEmail,
      toName: req.userName,
      subject: `Refund Request Declined — Order ${code}`,
      text: `Hi ${req.userName || "there"}, your refund request for order ${code} (${req.network} ${req.gbAmount}GB to ${req.phoneNumber}) was rejected.${cleanReason ? ` Reason: ${cleanReason}` : ""} No funds were refunded and your order remains unchanged.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #dc2626; margin-top: 0;">Refund Request Rejected</h2>
          <p>Hi ${req.userName || "there"},</p>
          <p>Your refund request for order <strong>${code}</strong> (${req.network} ${req.gbAmount}GB to ${req.phoneNumber}) was <strong>rejected</strong>.</p>
          ${
            cleanReason
              ? `<div style="margin: 16px 0; padding: 12px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; color: #991b1b; font-size: 14px;"><strong>Reason:</strong> ${cleanReason.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`
              : ""
          }
          <p style="font-size: 13px; color: #475569;">No funds were refunded and your order remains unchanged. If you have questions, please contact support.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send refund rejected email:", err);
  }
}

export async function createOrAutoApproveRefundRequest(params: {
  orderId: number;
  userId: string;
  userName: string;
  userEmail: string;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  orderAmount: number;
  refundAmount: number;
  isStorefront: boolean;
  storefrontCode?: string | null;
}): Promise<{ mode: RefundApprovalMode; record: RefundRequestRecord }> {
  const mode = await getRefundRequestMode();
  const list = await listRefundRequests();

  const existingPending = list.find(
    (r) => r.orderId === params.orderId && r.status === "PENDING"
  );
  if (existingPending) {
    return { mode: "manual", record: existingPending };
  }

  // Prevent double-refunding if this order was already approved or refunded previously
  const alreadyApproved = list.find(
    (r) => r.orderId === params.orderId && r.status === "APPROVED"
  );
  if (alreadyApproved) {
    throw new Error("This order has already been refunded and cannot be refunded again.");
  }
  const [priorWalletRefund, priorStorefrontRefund] = await Promise.all([
    prisma.walletTransaction.findFirst({
      where: { reference: `REF-ORDER-${params.orderId}` },
      select: { id: true },
    }),
    prisma.storefrontWalletTransaction.findFirst({
      where: { reference: `REF-COST-ORDER-${params.orderId}` },
      select: { id: true },
    }),
  ]);
  if (priorWalletRefund || priorStorefrontRefund) {
    throw new Error("This order has already been refunded and cannot be refunded again.");
  }

  const now = new Date().toISOString();
  const record: RefundRequestRecord = {
    id: `RR-${params.orderId}-${Date.now().toString(36).toUpperCase()}`,
    orderId: params.orderId,
    userId: params.userId,
    userName: params.userName,
    userEmail: params.userEmail,
    phoneNumber: params.phoneNumber,
    network: params.network,
    gbAmount: params.gbAmount,
    orderAmount: params.orderAmount,
    refundAmount: params.refundAmount,
    isStorefront: params.isStorefront,
    storefrontCode: params.storefrontCode ?? null,
    status: mode === "auto" ? "APPROVED" : "PENDING",
    processedBy: mode === "auto" ? "AUTO" : null,
    requestedAt: now,
    processedAt: mode === "auto" ? now : null,
  };

  if (mode === "auto") {
    await changeOrderStatus(
      params.orderId,
      "CANCELLED",
      params.isStorefront
        ? "Auto-approved refund — product cost credited to storefront payout; all profits reversed."
        : "Auto-approved refund to main wallet; all profits reversed.",
      { id: params.userId, label: params.userEmail },
      { force: true }
    );
    list.unshift(record);
    await saveRefundRequests(list);
    await sendRefundApprovedEmail(record);
    await recordAudit({
      userId: params.userId,
      actorLabel: params.userEmail,
      action: "refund_request.auto_approved",
      target: `order:${params.orderId}`,
      newValue: JSON.stringify({
        requestId: record.id,
        refundAmount: record.refundAmount,
        isStorefront: record.isStorefront,
      }),
    });
    return { mode: "auto", record };
  }

  list.unshift(record);
  await saveRefundRequests(list);
  await recordAudit({
    userId: params.userId,
    actorLabel: params.userEmail,
    action: "refund_request.created",
    target: `order:${params.orderId}`,
    newValue: JSON.stringify({
      requestId: record.id,
      refundAmount: record.refundAmount,
      isStorefront: record.isStorefront,
    }),
  });
  return { mode: "manual", record };
}

export async function cancelRefundRequestByUser(
  orderId: number,
  userId: string
): Promise<RefundRequestRecord | null> {
  const list = await listRefundRequests();
  const idx = list.findIndex(
    (r) => r.orderId === orderId && r.userId === userId && r.status === "PENDING"
  );
  if (idx === -1) return null;

  list[idx] = {
    ...list[idx],
    status: "CANCELLED_BY_USER",
    processedAt: new Date().toISOString(),
    processedBy: "USER",
  };
  await saveRefundRequests(list);
  return list[idx];
}

export async function approveRefundRequestByAdmin(
  requestId: string,
  admin: { id: string; email: string }
): Promise<{ ok: boolean; record?: RefundRequestRecord; error?: string }> {
  const list = await listRefundRequests();
  const idx = list.findIndex((r) => r.id === requestId);
  if (idx === -1) return { ok: false, error: "Refund request not found" };

  const req = list[idx];
  if (req.status !== "PENDING") {
    return { ok: false, error: `Request is already ${req.status}` };
  }

  // Strict guard: never approve a refund if the order was already refunded once
  const alreadyApproved = list.find(
    (r) => r.orderId === req.orderId && r.status === "APPROVED" && r.id !== req.id
  );
  const [priorWalletRefund, priorStorefrontRefund] = await Promise.all([
    prisma.walletTransaction.findFirst({
      where: { reference: `REF-ORDER-${req.orderId}` },
      select: { id: true },
    }),
    prisma.storefrontWalletTransaction.findFirst({
      where: { reference: `REF-COST-ORDER-${req.orderId}` },
      select: { id: true },
    }),
  ]);
  if (alreadyApproved || priorWalletRefund || priorStorefrontRefund) {
    return {
      ok: false,
      error: "This order has already been refunded and cannot be refunded again.",
    };
  }

  await changeOrderStatus(
    req.orderId,
    "CANCELLED",
    req.isStorefront
      ? "Refund approved by admin — product cost credited to storefront payout; all profits reversed."
      : "Refund approved by admin — credited to main wallet; all profits reversed.",
    { id: admin.id, label: admin.email },
    { force: true }
  );

  const updated: RefundRequestRecord = {
    ...req,
    status: "APPROVED",
    processedBy: admin.email,
    processedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  await saveRefundRequests(list);
  await sendRefundApprovedEmail(updated);
  await recordAudit({
    userId: admin.id,
    actorLabel: admin.email,
    action: "refund_request.approved",
    target: `order:${req.orderId}`,
    newValue: JSON.stringify({
      requestId: req.id,
      refundAmount: req.refundAmount,
      isStorefront: req.isStorefront,
    }),
  });

  return { ok: true, record: updated };
}

export async function rejectRefundRequestByAdmin(
  requestId: string,
  admin: { id: string; email: string },
  reason?: string | null
): Promise<{ ok: boolean; record?: RefundRequestRecord; error?: string }> {
  const list = await listRefundRequests();
  const idx = list.findIndex((r) => r.id === requestId);
  if (idx === -1) return { ok: false, error: "Refund request not found" };

  const req = list[idx];
  if (req.status !== "PENDING") {
    return { ok: false, error: `Request is already ${req.status}` };
  }

  const cleanReason = reason?.trim() || null;
  const updated: RefundRequestRecord = {
    ...req,
    status: "REJECTED",
    rejectionReason: cleanReason,
    processedBy: admin.email,
    processedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  await saveRefundRequests(list);
  await sendRefundRejectedEmail(updated, cleanReason);
  await recordAudit({
    userId: admin.id,
    actorLabel: admin.email,
    action: "refund_request.rejected",
    target: `order:${req.orderId}`,
    newValue: JSON.stringify({
      requestId: req.id,
      reason: cleanReason,
    }),
  });

  return { ok: true, record: updated };
}
