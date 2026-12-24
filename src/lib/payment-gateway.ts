import { getSetting } from "@/lib/orders";
import {
  isPaystackConfigured,
  initializeTransaction,
  verifyTransaction,
  calculatePaystackFee,
  getPaystackFeePercentAsync,
} from "@/lib/paystack";
import {
  isMoolreConfigured,
  initializeMoolrePayment,
  verifyMoolreTransaction,
} from "@/lib/moolre";

export type PaymentGatewayId = "paystack" | "moolre";
export type PaymentScope = "topup" | "orders" | "afa" | "storefront" | "signup";

export interface PaymentGatewayConfig {
  activeGateway: PaymentGatewayId;
  feePercent: number;
  paystackEnabled: boolean;
  topupEnabled: boolean;
  ordersEnabled: boolean;
  afaEnabled: boolean;
  storefrontEnabled: boolean;
  moolreEnabled: boolean;
  moolreTopupEnabled: boolean;
  moolreOrdersEnabled: boolean;
  moolreAfaEnabled: boolean;
  moolreStorefrontEnabled: boolean;
  moolreFeePercent: number;
  moolreConfigured: boolean;
  paystackConfigured: boolean;
}

export async function getActivePaymentGateway(): Promise<PaymentGatewayId> {
  const raw = (await getSetting("active_payment_gateway", "paystack")).trim().toLowerCase();
  return raw === "moolre" ? "moolre" : "paystack";
}

export async function getPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const [
    activeGateway,
    feePercent,
    paystackEnabledRaw,
    topupEnabledRaw,
    ordersEnabledRaw,
    afaEnabledRaw,
    storefrontEnabledRaw,
    moolreEnabledRaw,
    moolreTopupEnabledRaw,
    moolreOrdersEnabledRaw,
    moolreAfaEnabledRaw,
    moolreStorefrontEnabledRaw,
    moolreFeePercentRaw,
    paystackConfigured,
    moolreConfigured,
  ] = await Promise.all([
    getActivePaymentGateway(),
    getPaystackFeePercentAsync(),
    getSetting("paystack_enabled", "true"),
    getSetting("paystack_topup_enabled", "true"),
    getSetting("paystack_orders_enabled", "true"),
    getSetting("paystack_afa_enabled", "true"),
    getSetting("paystack_storefront_enabled", "true"),
    getSetting("moolre_enabled", "true"),
    getSetting("moolre_topup_enabled", "true"),
    getSetting("moolre_orders_enabled", "true"),
    getSetting("moolre_afa_enabled", "true"),
    getSetting("moolre_storefront_enabled", "true"),
    getSetting("moolre_fee_percent", "0"),
    isPaystackConfigured(),
    isMoolreConfigured(),
  ]);

  const parsedMoolreFee = parseFloat(moolreFeePercentRaw || "0");
  const moolreFeePercent =
    Number.isFinite(parsedMoolreFee) && parsedMoolreFee >= 0 && parsedMoolreFee < 100
      ? Math.round(parsedMoolreFee * 100) / 100
      : 0;

  return {
    activeGateway,
    feePercent: activeGateway === "moolre" ? moolreFeePercent : feePercent,
    paystackEnabled: paystackEnabledRaw !== "false",
    topupEnabled: topupEnabledRaw !== "false",
    ordersEnabled: ordersEnabledRaw !== "false",
    afaEnabled: afaEnabledRaw !== "false",
    storefrontEnabled: storefrontEnabledRaw !== "false",
    moolreEnabled: moolreEnabledRaw !== "false",
    moolreTopupEnabled: moolreTopupEnabledRaw !== "false",
    moolreOrdersEnabled: moolreOrdersEnabledRaw !== "false",
    moolreAfaEnabled: moolreAfaEnabledRaw !== "false",
    moolreStorefrontEnabled: moolreStorefrontEnabledRaw !== "false",
    moolreFeePercent,
    paystackConfigured,
    moolreConfigured,
  };
}

export async function checkPaymentAvailability(scope: PaymentScope): Promise<{
  allowed: boolean;
  gateway: PaymentGatewayId;
  reason?: string;
}> {
  const cfg = await getPaymentGatewayConfig();
  const gateway = cfg.activeGateway;

  // Scope toggles apply when Paystack is active (and block Paystack specifically)
  if (gateway === "paystack") {
    if (!cfg.paystackEnabled) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack payments are currently disabled by the administrator.",
      };
    }
    if (scope === "topup" && !cfg.topupEnabled) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack top-ups are currently disabled.",
      };
    }
    if (scope === "orders" && !cfg.ordersEnabled) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack payments for orders are currently disabled.",
      };
    }
    if (scope === "afa" && !cfg.afaEnabled) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack payments for AFA registration are currently disabled.",
      };
    }
    if (scope === "storefront" && !cfg.storefrontEnabled) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack payments for storefront orders are currently disabled.",
      };
    }
    if (!cfg.paystackConfigured) {
      return {
        allowed: false,
        gateway,
        reason: "Paystack is not configured. Please contact support.",
      };
    }
    return { allowed: true, gateway };
  }

  // Moolre active
  if (!cfg.moolreEnabled) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre payments are currently disabled by the administrator.",
    };
  }
  if (scope === "topup" && !cfg.moolreTopupEnabled) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre top-ups are currently disabled.",
    };
  }
  if (scope === "orders" && !cfg.moolreOrdersEnabled) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre payments for orders are currently disabled.",
    };
  }
  if (scope === "afa" && !cfg.moolreAfaEnabled) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre payments for AFA registration are currently disabled.",
    };
  }
  if (scope === "storefront" && !cfg.moolreStorefrontEnabled) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre payments for storefront orders are currently disabled.",
    };
  }
  if (!cfg.moolreConfigured) {
    return {
      allowed: false,
      gateway,
      reason: "Moolre payment gateway is not configured yet. Please contact support.",
    };
  }
  return { allowed: true, gateway };
}

export function calculateFeeWithPercent(amountGhs: number, feePercent: number) {
  return calculatePaystackFee(amountGhs, feePercent);
}

export async function initializeGatewayPayment(input: {
  email: string;
  amountPesewas: number;
  reference: string;
  callbackUrl: string; // Browser redirect URL for Paystack & Moolre
  webhookUrl?: string; // Server callback URL for Moolre
  metadata?: Record<string, unknown>;
  gatewayOverride?: PaymentGatewayId;
}): Promise<{
  authorization_url: string;
  reference: string;
  gateway: PaymentGatewayId;
}> {
  const gateway = input.gatewayOverride ?? (await getActivePaymentGateway());

  if (gateway === "moolre") {
    const res = await initializeMoolrePayment({
      email: input.email,
      amountPesewas: input.amountPesewas,
      reference: input.reference,
      redirectUrl: input.callbackUrl,
      callbackUrl: input.webhookUrl || input.callbackUrl.replace(/\/api\/.*/, "/api/webhooks/moolre"),
      metadata: input.metadata,
    });
    return { ...res, gateway: "moolre" };
  }

  const res = await initializeTransaction({
    email: input.email,
    amountPesewas: input.amountPesewas,
    reference: input.reference,
    callbackUrl: input.callbackUrl,
    metadata: input.metadata,
  });
  return {
    authorization_url: res.authorization_url,
    reference: res.reference,
    gateway: "paystack",
  };
}

export async function verifyGatewayTransaction(
  reference: string,
  preferredGateway?: PaymentGatewayId
): Promise<{
  status: string;
  reference: string;
  amount: number; // pesewas
  currency: string;
  channel?: string;
  metadata?: Record<string, unknown>;
  gateway: PaymentGatewayId;
}> {
  const primary = preferredGateway ?? (await getActivePaymentGateway());
  const secondary: PaymentGatewayId = primary === "paystack" ? "moolre" : "paystack";

  const tryVerify = async (gw: PaymentGatewayId) => {
    if (gw === "moolre") {
      if (!(await isMoolreConfigured())) throw new Error("Moolre not configured");
      const v = await verifyMoolreTransaction(reference);
      return {
        status: v.status,
        reference: v.reference,
        amount: v.amount,
        currency: v.currency,
        channel: v.channel,
        metadata: v.metadata,
        gateway: "moolre" as const,
      };
    }
    if (!(await isPaystackConfigured())) throw new Error("Paystack not configured");
    const v = await verifyTransaction(reference);
    return {
      status: v.status,
      reference: v.reference,
      amount: v.amount,
      currency: v.currency,
      channel: v.channel,
      metadata: (v as unknown as { metadata?: Record<string, unknown> }).metadata,
      gateway: "paystack" as const,
    };
  };

  try {
    return await tryVerify(primary);
  } catch (primaryErr) {
    // Fallback to the other gateway if configured (helps when admin switches gateways with in-flight orders)
    try {
      return await tryVerify(secondary);
    } catch {
      throw primaryErr;
    }
  }
}
