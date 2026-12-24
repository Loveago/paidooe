import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  AUTO_PROVIDERS,
  MANUAL_PROVIDERS,
  loadProviderPricingStore,
  saveManualProviderPrices,
  savePackageCostPricesBulk,
  syncAutoProviderPrices,
  type AutoPricedProvider,
  type ManualPricedProvider,
} from "@/lib/provider-pricing";

export async function GET() {
  try {
    await requireAdmin();
    const store = await loadProviderPricingStore();
    return NextResponse.json({
      caches: store.caches,
      manual: store.manual,
      packageCosts: store.packageCosts,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const rawProvider = String(body?.provider || "ALL").toUpperCase();

    if (
      rawProvider !== "ALL" &&
      !AUTO_PROVIDERS.includes(rawProvider as AutoPricedProvider)
    ) {
      return apiError(400, "Invalid provider for auto-sync");
    }

    const { results } = await syncAutoProviderPrices(
      rawProvider as AutoPricedProvider | "ALL"
    );
    const store = await loadProviderPricingStore();
    return NextResponse.json({ ok: true, results, caches: store.caches });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));

    if (body?.manualProvider && body?.prices && typeof body.prices === "object") {
      const p = String(body.manualProvider).toUpperCase() as ManualPricedProvider;
      if (!MANUAL_PROVIDERS.includes(p)) {
        return apiError(400, "Invalid manual provider");
      }
      const saved = await saveManualProviderPrices(p, body.prices);
      return NextResponse.json({ ok: true, provider: p, prices: saved });
    }

    if (body?.packageCosts && typeof body.packageCosts === "object") {
      const saved = await savePackageCostPricesBulk(body.packageCosts);
      return NextResponse.json({ ok: true, packageCosts: saved });
    }

    return apiError(400, "Provide manualProvider+prices or packageCosts");
  } catch (err) {
    return handleRouteError(err);
  }
}
