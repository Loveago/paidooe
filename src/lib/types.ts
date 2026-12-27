export type NavigationTab =
  | "send_order"
  | "sent_orders"
  | "packages"
  | "reports"
  | "billing"
  | "api_docs";

export type UserRole = "ADMIN" | "MANAGER" | "SECRETARY" | "RESELLER" | "AGENT" | "USER";
export type UserStatus = "ACTIVE" | "DISABLED" | "FROZEN" | "PENDING_PAYMENT";

/** Roles that can access the Storefront and API features */
const STOREFRONT_API_ROLES: UserRole[] = ["ADMIN", "MANAGER", "RESELLER", "AGENT"];

export function canAccessStorefront(_role?: UserRole | string): boolean {
  return true;
}

export function canAccessDeveloperApi(_role?: UserRole | string, _referredById?: string | null): boolean {
  return true;
}

export type NetworkProvider = "MTN" | "TELECEL" | "AIRTELTIGO" | "AIRTELTIGO_BIGTIME";

export type OrderStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "CANCELLED"
  | "FAILED"
  | "REFUNDED"
  | "AWAITING_VERIFICATION"
  | "AWAITING_DELIVERY"
  | "MANUAL_IN_PROGRESS";

/** Display alias — COMPLETED is stored as SUCCESS in the database. */
export type OrderStatusOrCompleted = OrderStatus | "COMPLETED";

export const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "PROCESSING",
  "SUCCESS",
  "CANCELLED",
  "FAILED",
  "REFUNDED",
  "AWAITING_VERIFICATION",
  "AWAITING_DELIVERY",
  "MANUAL_IN_PROGRESS",
];

export const NETWORKS: NetworkProvider[] = ["MTN", "TELECEL", "AIRTELTIGO", "AIRTELTIGO_BIGTIME"];

export const ROLES: UserRole[] = ["ADMIN", "MANAGER", "SECRETARY", "RESELLER", "AGENT", "USER"];

export type BatchStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export const BATCH_STATUSES: BatchStatus[] = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
];

/** Export batches never sit in PENDING — they start at PROCESSING when the file is generated. */
export type ExportBatchStatus = Exclude<BatchStatus, "PENDING">;

export const EXPORT_BATCH_STATUSES: ExportBatchStatus[] = [
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
];

export type DeliveryReportStatus = "OPEN" | "UNDER_REVIEW" | "INVESTIGATING" | "DELIVERED" | "RESOLVED" | "REFUNDED" | "CONFIRM_SENT" | "REJECTED";

export const DELIVERY_REPORT_STATUSES: DeliveryReportStatus[] = [
  "OPEN",
  "UNDER_REVIEW",
  "INVESTIGATING",
  "DELIVERED",
  "RESOLVED",
  "REFUNDED",
  "CONFIRM_SENT",
  "REJECTED",
];

/** Report statuses that block a new "Not Received" report for the same order (§7). */
export const ACTIVE_DELIVERY_REPORT_STATUSES: DeliveryReportStatus[] = ["OPEN", "UNDER_REVIEW", "INVESTIGATING", "DELIVERED"];

/** The 24-hour "Not Received" reporting window (§3). */
export const REPORT_WINDOW_HOURS = 24;

export function reportWindowEnd(completedAt: Date | string, windowHours: number = REPORT_WINDOW_HOURS): Date {
  const completed = typeof completedAt === "string" ? new Date(completedAt) : completedAt;
  return new Date(completed.getTime() + windowHours * 60 * 60 * 1000);
}

export function isWithinReportWindow(
  completedAt: Date | string | null | undefined,
  now: Date = new Date(),
  windowHours: number = REPORT_WINDOW_HOURS
): boolean {
  if (!completedAt) return false;
  const completed = typeof completedAt === "string" ? new Date(completedAt) : completedAt;
  return now.getTime() >= completed.getTime() && now.getTime() <= reportWindowEnd(completed, windowHours).getTime();
}

/** Human readable remaining window, e.g. "23h 41m" (§6). */
export function formatWindowRemaining(endsAt: Date | string, now: Date = new Date()): string {
  const end = typeof endsAt === "string" ? new Date(endsAt) : endsAt;
  const ms = end.getTime() - now.getTime();
  if (ms <= 0) return "expired";
  const totalMinutes = Math.floor(ms / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h ${m}m remaining` : `${m}m remaining`;
}

/** Delivery report display code, e.g. NR-00184 (§14). */
export function deliveryReportCode(seq: number | null | undefined): string {
  return `NR-${String(seq ?? 0).padStart(5, "0")}`;
}

/** Allowed order status transitions (§16). `true` = allowed without override, "OVERRIDE" = admin override required. */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, true | "OVERRIDE">>> = {
  PENDING: { AWAITING_VERIFICATION: true, AWAITING_DELIVERY: true, MANUAL_IN_PROGRESS: true, PROCESSING: true, SUCCESS: "OVERRIDE", FAILED: true, CANCELLED: true, REFUNDED: "OVERRIDE" },
  PROCESSING: { AWAITING_VERIFICATION: true, AWAITING_DELIVERY: true, MANUAL_IN_PROGRESS: true, SUCCESS: true, PENDING: "OVERRIDE", FAILED: true, CANCELLED: true, REFUNDED: "OVERRIDE" },
  SUCCESS: { REFUNDED: "OVERRIDE", FAILED: "OVERRIDE", CANCELLED: "OVERRIDE", MANUAL_IN_PROGRESS: "OVERRIDE" },
  FAILED: { AWAITING_VERIFICATION: true, AWAITING_DELIVERY: true, MANUAL_IN_PROGRESS: true, PROCESSING: true, PENDING: true, SUCCESS: "OVERRIDE", REFUNDED: "OVERRIDE", CANCELLED: "OVERRIDE" },
  CANCELLED: { AWAITING_VERIFICATION: true, AWAITING_DELIVERY: true, MANUAL_IN_PROGRESS: true, PENDING: "OVERRIDE", PROCESSING: "OVERRIDE", REFUNDED: "OVERRIDE", SUCCESS: "OVERRIDE", FAILED: "OVERRIDE" },
  REFUNDED: { PENDING: "OVERRIDE", PROCESSING: "OVERRIDE", MANUAL_IN_PROGRESS: "OVERRIDE", AWAITING_VERIFICATION: "OVERRIDE", AWAITING_DELIVERY: "OVERRIDE" },
  AWAITING_VERIFICATION: { PENDING: true, AWAITING_DELIVERY: true, MANUAL_IN_PROGRESS: true, PROCESSING: true, SUCCESS: "OVERRIDE", FAILED: true, CANCELLED: true, REFUNDED: "OVERRIDE" },
  AWAITING_DELIVERY: { PENDING: true, AWAITING_VERIFICATION: true, MANUAL_IN_PROGRESS: true, PROCESSING: true, SUCCESS: "OVERRIDE", FAILED: true, CANCELLED: true, REFUNDED: "OVERRIDE" },
  MANUAL_IN_PROGRESS: { PENDING: true, AWAITING_VERIFICATION: true, AWAITING_DELIVERY: true, PROCESSING: true, SUCCESS: "OVERRIDE", FAILED: true, CANCELLED: true, REFUNDED: "OVERRIDE" },
};

/** Normalize a status coming from the UI/API — COMPLETED/PROCESSED is stored as SUCCESS, REFUND as REFUNDED. */
export function normalizeOrderStatus(status: string): OrderStatus {
  const upper = (status || "").toUpperCase().trim().replace(/[\s-]+/g, "_");
  if (upper === "COMPLETED" || upper === "PROCESSED" || upper === "DELIVERED" || upper === "SUCCESS") return "SUCCESS";
  if (upper === "REFUND" || upper === "REFUNDED" || upper === "REFUNDED_AND_RE_IMBURSED" || upper === "REFUNDED_AND_REIMBURSED") return "REFUNDED";
  if (upper === "AWAITING_VERIFICATION" || upper === "AWAITS_VERIFICATION") return "AWAITING_VERIFICATION";
  if (upper === "AWAITING_DELIVERY" || upper === "AWAITS_DELIVERY") return "AWAITING_DELIVERY";
  if (upper === "MANUAL_IN_PROGRESS") return "MANUAL_IN_PROGRESS";
  if (upper === "PENDING" || upper === "UNDELIVERED") return "PENDING";
  if (upper === "PROCESSING") return "PROCESSING";
  if (upper === "FAILED" || upper === "FAILED_AND_REFUNDED") return "FAILED";
  if (upper === "CANCELLED" || upper === "CANCELED" || upper === "CANCEL_AND_REFUND") return "CANCELLED";
  return status as OrderStatus;
}

/** Optional secondary payment status shown for refund-related order statuses. */
export function getOrderPaymentStatusLabel(status: string): string | null {
  const norm = normalizeOrderStatus(status);
  if (norm === "CANCELLED" || norm === "FAILED") return "Refunded";
  if (norm === "REFUNDED") return "Re-imbursed";
  return null;
}

export function canTransition(from: string, to: string): { allowed: boolean; override: boolean } {
  const map = ALLOWED_ORDER_TRANSITIONS[normalizeOrderStatus(from)];
  if (!map) return { allowed: false, override: false };
  const entry = map[normalizeOrderStatus(to)];
  if (entry === true) return { allowed: true, override: false };
  if (entry === "OVERRIDE") return { allowed: true, override: true };
  return { allowed: false, override: false };
}

export const TERMINAL_ORDER_STATUSES: OrderStatus[] = ["SUCCESS", "FAILED", "CANCELLED", "REFUNDED"];

/**
 * Only orders in these statuses allow a customer to place another order for the
 * same recipient number. Any other status blocks with "An order already exists".
 */
export const REORDER_ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  "SUCCESS",   // Delivered
  "FAILED",    // Failed and Refunded
  "CANCELLED", // Cancel and Refund
  "REFUNDED",  // Refunded and Re-imbursed
];

export const REORDER_ALLOWED_RAW_STATUSES: string[] = [
  "SUCCESS",
  "DELIVERED",
  "COMPLETED",
  "PROCESSED",
  "FAILED",
  "FAILED_AND_REFUNDED",
  "CANCELLED",
  "CANCELED",
  "CANCEL_AND_REFUND",
  "REFUNDED",
  "REFUND",
  "REFUNDED_AND_RE_IMBURSED",
  "REFUNDED_AND_REIMBURSED",
];

export function isBlockingOrderStatus(status: string): boolean {
  return !REORDER_ALLOWED_ORDER_STATUSES.includes(normalizeOrderStatus(status));
}

export interface DataPackage {
  id: string;
  network: NetworkProvider;
  gbAmount: number;
  label: string;
  priceGHS: number;
  pricePerAllocation: string;
  active: boolean;
}

export interface OrderRecord {
  id: string;
  code: string;
  userId: string;
  phoneNumber: string;
  network: NetworkProvider;
  packageId: string | null;
  gbAmount: number;
  amount: number;
  status: OrderStatus;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  username?: string | null;
  email: string;
  role: UserRole;
  status: string;
  balance: number;
  pricingProfileId: string | null;
  referredById?: string | null;
  affiliateBalance?: number;
  createdAt?: string | null;
}

export const STATUS_META: Record<
  string,
  { label: string; className: string; dot: string }
> = {
  AWAITING_PAYMENT: {
    label: "Awaiting Payment",
    className: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    dot: "bg-slate-400",
  },
  AWAITING_VERIFICATION: {
    label: "Awaits Verification",
    className: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20",
    dot: "bg-orange-500",
  },
  AWAITING_DELIVERY: {
    label: "Awaits Delivery",
    className: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
    dot: "bg-sky-500",
  },
  MANUAL_IN_PROGRESS: {
    label: "Manual In-Progress",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20",
    dot: "bg-indigo-500",
  },
  PENDING: {
    label: "Undelivered",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  Pending: {
    label: "Undelivered",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  PROCESSING: {
    label: "Processing",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  Processing: {
    label: "Processing",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  SUCCESS: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  COMPLETED: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  PROCESSED: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  Processed: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  FAILED: {
    label: "Failed and Refunded",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
    dot: "bg-red-500",
  },
  CANCELLED: {
    label: "Cancel and Refund",
    className: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-400 dark:border-slate-500/20",
    dot: "bg-slate-400",
  },
  REFUNDED: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
  REFUND: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
  Refund: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
};

export function formatGHS(amount: number): string {
  return `GHS ${amount.toFixed(2)}`;
}

/**
 * Sanitizes provider-originated failure reasons or administrative responses so customers
 * never see wholesale provider cost prices (e.g. Clickyfied's "Refunded GHS 18.75")
 * or provider names. Instead, it displays the price configured on our website
 * (e.g. "Refunded GHS 25.00" based on order.amount).
 */
const INTERNAL_CUSTOMER_HIDDEN_PATTERN =
  /queued\s+for\b|batch\s+dispatch|topupgh_lock|topupgh_check|sends\s+at\s+\d+\s+orders|waiting\s+for\s+dispatch|awaiting\s+dispatch|dispatched\s+in\s+batch|minimum\s+\d+\s+orders\s+required|per\s+api\s+request|api\s+request|rate\s*limit|too\s+many\s+requests|insufficient\s+(?:balance|funds|wallet)|api\s*key|unauthorized|forbidden|bad\s+gateway|internal\s+server\s+error|http\s*[45]\d\d|status\s*code\s*[45]\d\d|provider\s+(?:error|failed|rejected|timeout|unavailable|paused)|\[provider\s+failed\]|beneficiar(?:y|ies)\s+check|no\s+valid\s+(?:items?|packages?)|order\s+not\s+sent|dispatch\s+outcome|held\s+on\s+pending|admin[\s-]+locked|monthly\s+limit/i;

export function sanitizeCustomerRefundNote(
  note: string | null | undefined,
  orderAmount?: number | null
): string | null {
  if (!note) return null;
  let text = note.trim();
  if (!text) return null;

  // Never show internal queue/lock/batch-dispatch/API-error sub-messages to customers,
  // but preserve any bracketed wallet/storefront credit notice appended after them.
  if (INTERNAL_CUSTOMER_HIDDEN_PATTERN.test(text)) {
    const creditMatch = text.match(/\[Amount has been credited to (?:StorefrontWallet|wallet)\]/i);
    if (creditMatch) {
      return `Order failed ${creditMatch[0]}`;
    }
    if (/amount has been credited to storefrontwallet/i.test(text)) {
      return "Order failed [Amount has been credited to StorefrontWallet]";
    }
    return null;
  }

  const websitePriceStr =
    typeof orderAmount === "number" && !isNaN(orderAmount) && orderAmount > 0
      ? `GHS ${orderAmount.toFixed(2)}`
      : null;

  const isRefund = /refund/i.test(text);

  if (isRefund) {
    if (websitePriceStr) {
      // 1. Replace explicit refund price patterns like "Refunded GHS 18.75 on Clickyfied", "Refunded GH₵ 18.75", "Refunded 18.75", "Refunded 5 GB"
      text = text.replace(
        /refund(?:ed)?(?:\s+(?:on|by)\s+[a-z0-9_-]+(?:\s*provider)?)?\s*[:\-–]?\s*(?:(?:ghs|gh₵)\s*)?[0-9]+(?:\.[0-9]+)?(?:\s*gb)?/gi,
        `Refunded ${websitePriceStr}`
      );
      // 2. Also handle phrases like "Refunded by Clickyfied provider", "Refunded on Clickyfied", "Order failed on Clickyfied and was refunded"
      text = text.replace(
        /refund(?:ed)?\s+(?:on|by)\s+[a-z0-9_-]+(?:\s*provider)?/gi,
        `Refunded ${websitePriceStr}`
      );
      if (/order failed (?:on|by) [a-z0-9_-]+ and was refunded/i.test(text)) {
        text = text.replace(/order failed (?:on|by) [a-z0-9_-]+ and was refunded/gi, `Refunded ${websitePriceStr}`);
      }
    } else {
      // If amount is not known, ensure wholesale numbers are masked
      text = text.replace(
        /refund(?:ed)?(?:\s+(?:on|by)\s+[a-z0-9_-]+(?:\s*provider)?)?\s*[:\-–]?\s*(?:(?:ghs|gh₵)\s*)?[0-9]+(?:\.[0-9]+)?(?:\s*gb)?/gi,
        "Refunded"
      );
    }
  }

  const cleaned = sanitizeCustomerFacingText(text);
  if (cleaned) return cleaned;
  return isRefund ? (websitePriceStr ? `Refunded ${websitePriceStr}` : "Refunded") : null;
}

/**
 * Sanitizes any text intended for user/customer display (status notes, history logs,
 * timeline events, error reasons, dialog labels) to strip all internal API provider
 * names (Clickyfied, Clickify, Bigwindata, Bigwin) and internal IDs.
 */
export function sanitizeCustomerFacingText(text: string | null | undefined): string | null {
  if (!text) return null;
  let s = String(text).trim();
  if (!s) return null;

  // Never expose internal queue/lock/batch-dispatch/API-error messages to customers
  if (INTERNAL_CUSTOMER_HIDDEN_PATTERN.test(s)) {
    return null;
  }

  // Mask internal batch codes / provider report IDs in notes
  s = s.replace(/\[PROVIDER_REPORT_ID:[^\]]+\]/gi, "");
  s = s.replace(/\[?CLICKYFIED_REPORT_ID:[^\]]+\]?/gi, "");
  s = s.replace(/CLICKYFIED:[a-z0-9_-]+(?::[a-z0-9_-]+)?/gi, "");
  s = s.replace(/TOPUPGH(?:_LOCK|_CHECK)?:[a-z0-9_-]+/gi, "");
  s = s.replace(/TSKCONNECT:[a-z0-9_-]+/gi, "");
  s = s.replace(/BIGWINDATA:[a-z0-9_-]+/gi, "");

  // Convert common provider failure/status phrases into clean customer language
  s = s.replace(/order marked as failed by [a-z0-9_-]+(?:\s*provider)?/gi, "Order delivery failed");
  s = s.replace(/marked as failed by [a-z0-9_-]+(?:\s*provider)?/gi, "Delivery failed");
  s = s.replace(/failed (?:on|by) [a-z0-9_-]+(?:\s*provider)?/gi, "Failed to deliver");
  s = s.replace(/dispatched via [a-z0-9_-]+ api(?:\s*\([^)]*\))?/gi, "Dispatched for automated delivery");
  s = s.replace(/dispatched to [a-z0-9_-]+(?:\s*\([^)]*\))?/gi, "Dispatched for delivery");
  s = s.replace(/updated via [a-z0-9_-]+ callback/gi, "Updated delivery status");
  s = s.replace(/synced with [a-z0-9_-]+/gi, "Delivery status synced");
  s = s.replace(/submitted in [a-z0-9_-]+(?: mtn)? batch/gi, "Submitted in automated batch");
  s = s.replace(/[a-z0-9_-]+ batch attempt \([^)]+\) failed/gi, "Batch delivery attempt failed");
  s = s.replace(/[a-z0-9_-]+ dispatch failed/gi, "Delivery processing failed");
  s = s.replace(/[a-z0-9_-]+ request timed out[^.]*/gi, "Delivery processing timed out");
  s = s.replace(/[a-z0-9_-]+ (?:http|api|request)[^:]*:\s*/gi, "Delivery processing error: ");
  s = s.replace(/delivery proof image received from [a-z0-9_-]+/gi, "Delivery proof image received");
  s = s.replace(/order confirmed sent\/resolved by [a-z0-9_-]+(?:\s*provider)?/gi, "Order confirmed delivered");
  s = s.replace(/issue resolved by [a-z0-9_-]+(?:\s*provider)?/gi, "Issue resolved");
  s = s.replace(/[a-z0-9_-]+ report update:\s*/gi, "Report update: ");

  // Strip ALL internal provider names explicitly
  s = s
    .replace(/on clickyfied/gi, "")
    .replace(/by clickyfied callback/gi, "")
    .replace(/by clickyfied provider/gi, "")
    .replace(/clickyfied callback/gi, "System Sync")
    .replace(/clickyfied api/gi, "System")
    .replace(/clickyfied provider/gi, "network provider")
    .replace(/clickyfied/gi, "")
    .replace(/clickify/gi, "")
    .replace(/bigwindata/gi, "")
    .replace(/bigwin/gi, "")
    .replace(/e?topup[\s_-]*ghs?(?:\s*gateway)?/gi, "")
    .replace(/gh[\s_-]*data[\s_-]*connect/gi, "")
    .replace(/gh[\s_-]*connect/gi, "")
    .replace(/tsk[\s_-]*connect/gi, "")
    .replace(/mycedinet/gi, "")
    .replace(/\(\s*order\s*#\s*\d+[^)]*\)/gi, "")
    .replace(/,?\s*batch\s+of\s+\d+/gi, "");

  // Clean up any double spaces, trailing colons or dashes
  s = s
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[:\-–\s]+/, "")
    .replace(/[:\-–\s]+$/, "")
    .trim();

  if (!s || s === ":" || s === "-" || s === "–" || /^gateway$/i.test(s)) {
    return null;
  }

  return s;
}

export function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function gbLabel(gb: number): string {
  return Number.isInteger(gb) ? `${gb} GB` : `${gb} GB`;
}

export const NETWORK_META: Record<NetworkProvider, { label: string; className: string; dot: string }> = {
  MTN: {
    label: "MTN",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-400",
  },
  TELECEL: {
    label: "Telecel",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
    dot: "bg-red-500",
  },
  AIRTELTIGO: {
    label: "AT iShare",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  AIRTELTIGO_BIGTIME: {
    label: "AT Big Time",
    className: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-400 dark:border-cyan-500/20",
    dot: "bg-cyan-500",
  },
};

export const BATCH_STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  PENDING: {
    label: "Undelivered",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  Pending: {
    label: "Undelivered",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  PROCESSING: {
    label: "Processing",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  Processing: {
    label: "Processing",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  COMPLETED: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  SUCCESS: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  PROCESSED: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  Processed: {
    label: "Delivered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  FAILED: {
    label: "Failed and Refunded",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
    dot: "bg-red-500",
  },
  CANCELLED: {
    label: "Cancel and Refund",
    className: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-400 dark:border-slate-500/20",
    dot: "bg-slate-400",
  },
  REFUNDED: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
  REFUND: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
  Refund: {
    label: "Refunded and Re-imbursed",
    className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
  AWAITING_VERIFICATION: {
    label: "Awaits Verification",
    className: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20",
    dot: "bg-orange-500",
  },
  AWAITING_DELIVERY: {
    label: "Awaits Delivery",
    className: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
    dot: "bg-sky-500",
  },
  MANUAL_IN_PROGRESS: {
    label: "Manual In-Progress",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20",
    dot: "bg-indigo-500",
  },
};

export const DELIVERY_REPORT_STATUS_META: Record<DeliveryReportStatus, { label: string; className: string; dot: string }> = {
  OPEN: {
    label: "UNDER REVIEW",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  UNDER_REVIEW: {
    label: "UNDER REVIEW",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  INVESTIGATING: {
    label: "INVESTIGATING",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  DELIVERED: {
    label: "CONFIRM SENT",
    className: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
    dot: "bg-sky-500",
  },
  CONFIRM_SENT: {
    label: "CONFIRM SENT",
    className: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
    dot: "bg-sky-500",
  },
  RESOLVED: {
    label: "RESOLVED",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  REFUNDED: {
    label: "REFUNDED",
    className: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20",
    dot: "bg-purple-500",
  },
  REJECTED: {
    label: "REJECTED",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
    dot: "bg-red-500",
  },
};

/** Batch action → which individual order statuses it applies to (§5/§13 eligible recipients). */
export const BATCH_ACTION_ELIGIBLE: Record<string, OrderStatus[]> = {
  PENDING: ["PROCESSING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],
  MARK_PENDING: ["PROCESSING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],
  Pending: ["PROCESSING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],

  PROCESSING: ["PENDING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],
  MARK_PROCESSING: ["PENDING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],
  Processing: ["PENDING", "FAILED", "CANCELLED", "SUCCESS", "REFUNDED"],

  PROCESSED: ["PENDING", "PROCESSING", "FAILED", "CANCELLED"],
  MARK_PROCESSED: ["PENDING", "PROCESSING", "FAILED", "CANCELLED"],
  MARK_COMPLETED: ["PENDING", "PROCESSING", "FAILED", "CANCELLED"],
  COMPLETED: ["PENDING", "PROCESSING", "FAILED", "CANCELLED"],
  Processed: ["PENDING", "PROCESSING", "FAILED", "CANCELLED"],

  MARK_FAILED: ["PENDING", "PROCESSING"],
  CANCEL: ["PENDING", "PROCESSING", "FAILED", "SUCCESS"],

  REFUND: ["PENDING", "PROCESSING", "SUCCESS", "FAILED", "CANCELLED"],
  MARK_REFUND: ["PENDING", "PROCESSING", "SUCCESS", "FAILED", "CANCELLED"],
  REFUNDED: ["PENDING", "PROCESSING", "SUCCESS", "FAILED", "CANCELLED"],
  Refund: ["PENDING", "PROCESSING", "SUCCESS", "FAILED", "CANCELLED"],
};

export const DEFAULT_NETWORK_VALIDITY: Record<string, string> = {
  MTN: "90 days",
  "MTN OBOLO": "Non-Expiry",
  TELECEL: "60 days",
  AIRTELTIGO: "60 days",
  AIRTELTIGO_ISHARE: "60 days",
  AIRTELTIGO_BIGTIME: "60 days",
};

export function getNetworkValidity(
  network: string,
  validityMap?: Record<string, string> | null
): string {
  const key = (network || "").trim();
  const upper = key.toUpperCase();
  if (validityMap) {
    const direct = validityMap[key] ?? validityMap[upper];
    if (typeof direct === "string" && direct.trim()) return direct.trim();
  }
  return DEFAULT_NETWORK_VALIDITY[key] ?? DEFAULT_NETWORK_VALIDITY[upper] ?? "Non-Expiry";
}

export { orderCode } from "./utils";
