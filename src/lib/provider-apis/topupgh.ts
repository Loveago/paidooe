import crypto from "crypto";
import type { TopUpGhConfig, NumberVerificationResult } from "./types";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";

const DEFAULT_RATE_LIMIT_RETRY_MS = 10_000;
const MAX_RATE_LIMIT_WAIT_MS = 65_000;
const MAX_RATE_LIMIT_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parses Retry-After or X-RateLimit-Reset header into a wait duration in ms.
 * Adds a small 500ms buffer so retries fire after the rate-limit window resets.
 */
function parseRateLimitDelayMs(headers: Headers, fallbackMs = DEFAULT_RATE_LIMIT_RETRY_MS): number {
  const now = Date.now();
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const asNum = Number(retryAfter.trim());
    if (Number.isFinite(asNum) && asNum > 0) {
      return Math.ceil(asNum * 1000) + 500;
    }
    const asDate = Date.parse(retryAfter);
    if (!Number.isNaN(asDate) && asDate > now) {
      return asDate - now + 500;
    }
  }

  const reset = headers.get("x-ratelimit-reset");
  if (reset) {
    const asNum = Number(reset.trim());
    if (Number.isFinite(asNum) && asNum > 0) {
      // Unix timestamp in milliseconds
      if (asNum > 1_000_000_000_000) {
        return Math.max(1000, asNum - now + 500);
      }
      // Unix timestamp in seconds
      if (asNum > 1_000_000_000) {
        return Math.max(1000, asNum * 1000 - now + 500);
      }
      // Relative seconds
      return Math.ceil(asNum * 1000) + 500;
    }
  }

  return fallbackMs;
}

/**
 * HTTP statuses where the provider explicitly rejected the request BEFORE
 * creating/charging an order (safe to unlock for later retry without double-send).
 */
export function isTopUpGhDefiniteRejection(status?: number | null): boolean {
  return status === 400 || status === 401 || status === 403 || status === 422 || status === 429;
}
export const DEFAULT_TOPUPGH_BASE_URL = "https://reseller.etopupgh.com/api/v1";
const SIGNATURE_PATH_PREFIX = "/topupgh-api/v1";

export type TopUpGhNetwork = "mtn" | "at" | "telecel";

export interface TopUpGhOrderItem {
  _beneficiary_number: string;
  network: TopUpGhNetwork;
  _data_size: number;
}

export interface TopUpGhProduct {
  id: number;
  name: string;
  price: string | number;
  data_size: string | number;
  network: string;
  in_stock: boolean;
}

export interface TopUpGhBeneficiaryResult {
  number: string;
  normalized: string;
  accepted: boolean;
  reason: string | null;
}

/**
 * Normalizes internal carrier identifiers to TopUpGH network codes:
 * "mtn", "at", or "telecel".
 */
export function normalizeTopUpGhNetwork(net: string): TopUpGhNetwork {
  const upper = (net || "").trim().toUpperCase();
  if (upper.startsWith("MTN")) return "mtn";
  if (upper.startsWith("TELECEL") || upper.includes("VODAFONE")) return "telecel";
  if (upper.startsWith("AIRTELTIGO") || upper.startsWith("AT")) return "at";
  return "mtn";
}

/**
 * Maps TopUpGH order/delivery statuses to internal Toppify statuses.
 */
export function mapTopUpGhStatus(
  rawStatus?: string | null
): "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED" | "CANCELLED" | "REFUNDED" {
  const s = (rawStatus || "").trim().toLowerCase();
  if (!s) return "PENDING";
  // Check negative/reversal phrases BEFORE positive substrings (e.g. "not delivered" before "delivered")
  if (s.includes("refund") || s.includes("revers")) return "REFUNDED";
  if (s.includes("cancel")) return "CANCELLED";
  if (
    s.includes("not delivered") ||
    s.includes("undelivered") ||
    s.includes("unsuccessful") ||
    s.includes("fail") ||
    s.includes("reject") ||
    s.includes("error")
  ) {
    return "FAILED";
  }
  if (
    s.includes("delivered") ||
    s.includes("completed") ||
    s.includes("success") ||
    s === "sent"
  ) {
    return "SUCCESS";
  }
  if (
    s.includes("processing") ||
    s.includes("retrying") ||
    s.includes("retry") ||
    s.includes("in_progress") ||
    s.includes("submitted") ||
    s.includes("queued")
  ) {
    return "PROCESSING";
  }
  return "PENDING";
}

/**
 * Client for TopUpGH Reseller API v1.4.0 (https://reseller.etopupgh.com/api/v1)
 * Uses HMAC-SHA256 signature over: timestamp + method + "/topupgh-api/v1/..." + body
 */
export class TopUpGhClient {
  private apiKey: string;
  private apiSecret: string;
  private baseUrl: string;

  constructor(config?: Partial<TopUpGhConfig>) {
    this.apiKey = (config?.apiKey || process.env.TOPUPGH_API_KEY || "").trim();
    this.apiSecret = (config?.apiSecret || process.env.TOPUPGH_API_SECRET || "").trim();
    this.baseUrl = (
      config?.baseUrl ||
      process.env.TOPUPGH_BASE_URL ||
      DEFAULT_TOPUPGH_BASE_URL
    ).replace(/\/+$/, "");
  }

  get isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiSecret);
  }

  private sign(method: string, signPath: string, body: string, timestamp: string): string {
    const payload = `${timestamp}${method.toUpperCase()}${signPath}${body}`;
    return crypto.createHmac("sha256", this.apiSecret).update(payload).digest("hex");
  }

  private async request<T = any>(
    method: "GET" | "POST",
    endpoint: string,
    opts?: {
      query?: Record<string, string | number | undefined>;
      body?: unknown;
      maxRateLimitRetries?: number;
    }
  ): Promise<T> {
    if (!this.apiKey || !this.apiSecret) {
      throw new Error("TopUpGH API key and secret are required.");
    }

    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const signEndpoint = `${SIGNATURE_PATH_PREFIX}${cleanEndpoint}`;
    const bodyStr = opts?.body !== undefined ? JSON.stringify(opts.body) : "";

    let url = `${this.baseUrl}${cleanEndpoint}`;
    if (opts?.query) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined && v !== null && String(v) !== "") {
          params.set(k, String(v));
        }
      }
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }

    const maxRetries = opts?.maxRateLimitRetries ?? MAX_RATE_LIMIT_RETRIES;
    let totalWaitedMs = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      // Always generate a fresh timestamp + HMAC signature on each attempt
      // so a waited retry never fails timestamp validation.
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = this.sign(method, signEndpoint, bodyStr, timestamp);

      const headers: Record<string, string> = {
        Accept: "application/json",
        "X-API-Key": this.apiKey,
        "X-Timestamp": timestamp,
        "X-API-Signature": signature,
      };
      if (method === "POST") {
        headers["Content-Type"] = "application/json";
      }

      // Network errors / timeouts throw immediately — NEVER retried on POST
      // because the provider may have already accepted and charged the order.
      const res = await fetch(url, {
        method,
        headers,
        body: method === "POST" ? bodyStr : undefined,
        cache: "no-store",
      });

      const data = await res.json().catch(() => ({}));

      // ONLY HTTP 429 (Rate Limit Exceeded) is safe to auto-retry, because
      // the rate limiter rejects the request BEFORE processing or charging.
      if (res.status === 429 && attempt < maxRetries) {
        const delayMs = parseRateLimitDelayMs(res.headers);
        if (delayMs > 0 && totalWaitedMs + delayMs <= MAX_RATE_LIMIT_WAIT_MS) {
          totalWaitedMs += delayMs;
          await sleep(delayMs);
          continue;
        }
      }

      if (!res.ok || data?.success === false) {
        const err: any = new Error(
          data?.message || data?.error || `TopUpGH API returned HTTP ${res.status}`
        );
        err.status = res.status;
        err.rawResponse = data;
        err.rateLimitRetriesAttempted = attempt;
        if (res.status === 429) {
          err.rateLimitDelayMs = parseRateLimitDelayMs(res.headers);
        }
        throw err;
      }

      return data as T;
    }

    throw new Error("TopUpGH API rate limit exceeded after retries.");
  }

  /** GET /test */
  async testConnection(): Promise<{ success: boolean; message: string; timestamp?: string; user_id?: number }> {
    return this.request("GET", "/test");
  }

  /** GET /products */
  async getProducts(network?: string, dataSize?: number): Promise<{ success: boolean; products: TopUpGhProduct[]; total: number }> {
    return this.request("GET", "/products", {
      query: {
        network: network ? normalizeTopUpGhNetwork(network) : undefined,
        data_size: dataSize,
      },
    });
  }

  /** GET /wallet/balance */
  async getWalletBalance(): Promise<{
    success: boolean;
    balance: number;
    currency: string;
    today?: { credit: number; debit: number };
  }> {
    return this.request("GET", "/wallet/balance");
  }

  /** GET /beneficiaries/check?number=... (single MTN number) */
  async checkBeneficiary(number: string): Promise<{ success: boolean; result: TopUpGhBeneficiaryResult }> {
    const normalized = normalizeGhanaPhoneNumber(number);
    return this.request("GET", "/beneficiaries/check", {
      query: { number: normalized },
    });
  }

  /** POST /beneficiaries/check (bulk MTN numbers, up to 500 per request) */
  async checkBeneficiariesBulk(
    numbers: string[],
    opts?: { maxRateLimitRetries?: number }
  ): Promise<NumberVerificationResult> {
    const unique = Array.from(new Set(numbers.map((n) => normalizeGhanaPhoneNumber(n)).filter(Boolean)));
    if (unique.length === 0) {
      return { validNumbers: [], invalidNumbers: [] };
    }

    // Use single GET endpoint when checking 1 number (lower overhead & avoids POST rate limit)
    if (unique.length === 1) {
      const single = await this.checkBeneficiary(unique[0]);
      const accepted = Boolean(single?.result?.accepted);
      const norm = normalizeGhanaPhoneNumber(single?.result?.normalized || unique[0]);
      return {
        validNumbers: accepted ? [norm] : [],
        invalidNumbers: accepted ? [] : [norm],
        raw: single,
      };
    }

    const validNumbers: string[] = [];
    const invalidNumbers: string[] = [];
    const rawChunks: unknown[] = [];

    for (let i = 0; i < unique.length; i += 500) {
      const chunk = unique.slice(i, i + 500);
      const res = await this.request<{
        success: boolean;
        summary?: { total: number; accepted: number; rejected: number };
        results: TopUpGhBeneficiaryResult[];
      }>("POST", "/beneficiaries/check", {
        body: { numbers: chunk },
        maxRateLimitRetries: opts?.maxRateLimitRetries,
      });
      rawChunks.push(res);

      for (const r of res?.results || []) {
        const norm = normalizeGhanaPhoneNumber(r.normalized || r.number);
        if (r.accepted) {
          validNumbers.push(norm);
        } else {
          invalidNumbers.push(norm);
        }
      }
    }

    return { validNumbers, invalidNumbers, raw: rawChunks };
  }

  /** POST /orders/create (up to 300 beneficiaries per request) */
  async createOrders(orders: TopUpGhOrderItem[]): Promise<{
    success: boolean;
    message: string;
    order_id: number;
    total_amount: number;
    items_added: number;
    items_skipped: number;
    skipped_items?: Array<{
      phone?: string;
      reason?: string;
      item?: { _beneficiary_number?: string; network?: string; _data_size?: number };
    }>;
    wallet_deducted: number;
    previous_balance: number;
    new_balance: number;
  }> {
    return this.request("POST", "/orders/create", {
      body: { orders: orders.slice(0, 300) },
    });
  }

  /** GET /orders/{order_id} */
  async getOrderStatus(orderId: number | string): Promise<{
    success: boolean;
    order: { id: number; status: string; total: number; date_created: string };
  }> {
    return this.request("GET", `/orders/${encodeURIComponent(String(orderId))}`);
  }

  /** GET /orders/{order_id}/delivery-status */
  async getOrderDeliveryStatus(orderId: number | string): Promise<{
    success: boolean;
    order_id: number;
    delivery_status: Record<string, any>;
  }> {
    return this.request("GET", `/orders/${encodeURIComponent(String(orderId))}/delivery-status`);
  }

  /** GET /orders */
  async getAllOrders(
    page = 1,
    perPage = 20,
    status?: "completed" | "processing" | "pending"
  ): Promise<{
    success: boolean;
    orders?: any[];
    pagination: { total: number; per_page: number; current_page: number; total_pages: number };
  }> {
    return this.request("GET", "/orders", {
      query: { page, per_page: perPage, status },
    });
  }
}
