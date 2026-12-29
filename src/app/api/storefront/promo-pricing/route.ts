import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront, toPesewas, fromPesewas } from "@/lib/storefront";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getStorefrontPromoConfig,
  saveStorefrontPromoConfig,
} from "@/lib/storefront-promo";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const config = await getStorefrontPromoConfig(storefront.id);

    const pricesGHS: Record<string, number> = {};
    for (const [pkgId, pesewas] of Object.entries(config.prices)) {
      pricesGHS[pkgId] = Math.round(fromPesewas(pesewas) * 100) / 100;
    }

    return NextResponse.json({
      enabled: config.enabled,
      pricesGHS,
      updatedAt: config.updatedAt,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));

    const patch: { enabled?: boolean; prices?: Record<string, number | null> } = {};
    if (typeof body?.enabled === "boolean") {
      patch.enabled = body.enabled;
    }

    if (body?.pricesGHS && typeof body.pricesGHS === "object") {
      const pricesPesewas: Record<string, number | null> = {};
      for (const [pkgId, raw] of Object.entries(body.pricesGHS)) {
        if (raw === null || raw === "" || raw === undefined) {
          pricesPesewas[pkgId] = null;
          continue;
        }
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          return apiError(400, "All promo prices must be valid positive numbers.");
        }
        pricesPesewas[pkgId] = num === 0 ? null : toPesewas(num);
      }
      patch.prices = pricesPesewas;
    }

    const saved = await saveStorefrontPromoConfig(storefront.id, patch);

    const pricesGHS: Record<string, number> = {};
    for (const [pkgId, pesewas] of Object.entries(saved.prices)) {
      pricesGHS[pkgId] = Math.round(fromPesewas(pesewas) * 100) / 100;
    }

    return NextResponse.json({
      success: true,
      enabled: saved.enabled,
      pricesGHS,
      updatedAt: saved.updatedAt,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
