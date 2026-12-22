import { createHmac, timingSafeEqual } from "crypto";
import { getSetting } from "@/lib/orders";

/**
 * Moolre payment gateway client (Ghana: GHS).
 * Docs:
 * - Generate payment link: POST https://api.moolre.com/embed/link
 * - Check transaction status: POST https://api.moolre.com/open/transact/status
 */

const MOOLRE_BASE = "https://api.moolre.com";

export interface MoolreConfig {
  apiUser: string;
  publicKey: string;
  privateKey: string;
  accountNumber: string;
  webhookSecret: string;
}

export async function getMoolreConfig(): Promise<MoolreConfig> {
  const [apiUser, publicKey, privateKey, accountNumber, webhookSecret] = await Promise.all([
    getSetting("moolre_api_user", ""),
    getSetting("moolre_public_key", ""),
    getSetting("moolre_private_key", ""),
    getSetting("moolre_account_number", ""),
    getSetting("moolre_webhook_secret", ""),
  ]);

  return {
    apiUser: (apiUser || process.env.MOOLRE_API_USER || "").trim(),
    publicKey: (publicKey || process.env.MOOLRE_PUBLIC_KEY || "").trim(),
    privateKey: (privateKey || process.env.MOOLRE_PRIVATE_KEY || "").trim(),
    accountNumber: (accountNumber || process.env.MOOLRE_ACCOUNT_NUMBER || "").trim(),
    webhookSecret: (webhookSecret || process.env.MOOLRE_WEBHOOK_SECRET || "").trim(),
  };
}

export async function isMoolreConfigured(): Promise<boolean> {
  const cfg = await getMoolreConfig();
  return Boolean(cfg.apiUser && cfg.publicKey && cfg.accountNumber);
}

export interface MoolrePaymentLinkResult {
  authorization_url: string;
  reference: string;
}

export async function initializeMoolrePayment(input: {
  email: string;
  amountPesewas: number;
  reference: string;
  callbackUrl: string; // webhook/IPN notification URL
  redirectUrl: string; // browser redirect URL after payment
  metadata?: Record<string, unknown>;
  expirationMinutes?: number;
}): Promise<MoolrePaymentLinkResult> {
  const cfg = await getMoolreConfig();
  if (!cfg.apiUser || !cfg.publicKey || !cfg.accountNumber) {
    throw new Error("Moolre is not configured (missing API User, Public Key, or Account Number)");
  }

  const amountGhs = (input.amountPesewas / 100).toFixed(2);
  const res = await fetch(`${MOOLRE_BASE}/embed/link`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-USER": cfg.apiUser,
      "X-API-PUBKEY": cfg.publicKey,
    },
    body: JSON.stringify({
      type: 1,
      amount: amountGhs,
      currency: "GHS",
      accountnumber: cfg.accountNumber,
      email: input.email,
      externalref: input.reference,
      reusable: "0",
      expiration_time: input.expirationMinutes ?? 60,
      redirect: input.redirectUrl,
      callback: input.callbackUrl,
      metadata: input.metadata ?? {},
    }),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as {
    status?: number;
    code?: string;
    message?: string;
    data?: { authorization_url?: string; reference?: string };
  } | null;

  if (!res.ok || json?.status !== 1 || !json?.data?.authorization_url) {
    throw new Error(json?.message || `Moolre payment link failed (${res.status})`);
  }

  return {
    authorization_url: json.data.authorization_url,
    reference: json.data.reference || input.reference,
  };
}

export interface MoolreVerification {
  status: "success" | "failed" | "pending";
  reference: string;
  amount: number; // pesewas
  currency: string;
  channel?: string;
  metadata?: Record<string, unknown>;
  raw?: unknown;
}

export async function verifyMoolreTransaction(reference: string): Promise<MoolreVerification> {
  const cfg = await getMoolreConfig();
  if (!cfg.apiUser || !cfg.publicKey || !cfg.accountNumber) {
    throw new Error("Moolre is not configured");
  }

  const res = await fetch(`${MOOLRE_BASE}/open/transact/status`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-USER": cfg.apiUser,
      "X-API-PUBKEY": cfg.publicKey,
    },
    body: JSON.stringify({
      type: 1,
      idtype: 1,
      id: reference,
      accountnumber: cfg.accountNumber,
    }),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as {
    status?: number;
    message?: string;
    data?: {
      txstatus?: number;
      amount?: string | number;
      currency?: string;
      externalref?: string;
      payernetwork?: string;
      metadata?: Record<string, unknown>;
    };
  } | null;

  if (!res.ok || !json?.data) {
    throw new Error(json?.message || `Moolre status check failed (${res.status})`);
  }

  const d = json.data;
  const txStatus = Number(d.txstatus);
  const status: "success" | "failed" | "pending" =
    txStatus === 1 ? "success" : txStatus === 2 ? "failed" : "pending";
  const amountNum = Number(d.amount ?? 0);

  return {
    status,
    reference: d.externalref || reference,
    amount: Math.round((Number.isFinite(amountNum) ? amountNum : 0) * 100),
    currency: (d.currency || "GHS").toUpperCase(),
    channel: d.payernetwork,
    metadata: d.metadata,
    raw: json,
  };
}

/**
 * Verifies Moolre webhook HMAC signature if a webhook secret is configured.
 * If no secret is configured in settings, returns true so callers should still
 * verify the transaction server-side via verifyMoolreTransaction().
 */
export async function verifyMoolreWebhookSignature(
  rawBody: string,
  signature: string | null
): Promise<{ valid: boolean; secretConfigured: boolean }> {
  const cfg = await getMoolreConfig();
  if (!cfg.webhookSecret) {
    return { valid: true, secretConfigured: false };
  }
  if (!signature) {
    return { valid: false, secretConfigured: true };
  }
  const expected = createHmac("sha256", cfg.webhookSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim(), "utf8");
  return {
    valid: a.length === b.length && timingSafeEqual(a, b),
    secretConfigured: true,
  };
}
