import { NextResponse } from "next/server";
import { getPaymentGatewayConfig } from "@/lib/payment-gateway";

export const dynamic = "force-dynamic";

/**
 * Public non-sensitive payment configuration for client UIs (Buy Now cart,
 * Billing top-up, Storefront checkout, AFA).
 */
export async function GET() {
  const cfg = await getPaymentGatewayConfig();
  return NextResponse.json({
    activeGateway: cfg.activeGateway,
    feePercent: cfg.feePercent,
    paystackEnabled: cfg.paystackEnabled,
    topupEnabled: cfg.activeGateway === "moolre" ? cfg.moolreConfigured : cfg.paystackEnabled && cfg.topupEnabled,
    ordersEnabled: cfg.activeGateway === "moolre" ? cfg.moolreConfigured : cfg.paystackEnabled && cfg.ordersEnabled,
    afaEnabled: cfg.activeGateway === "moolre" ? cfg.moolreConfigured : cfg.paystackEnabled && cfg.afaEnabled,
    storefrontEnabled: cfg.activeGateway === "moolre" ? cfg.moolreConfigured : cfg.paystackEnabled && cfg.storefrontEnabled,
  });
}
