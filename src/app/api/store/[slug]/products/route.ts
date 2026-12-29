import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { fromPesewas, syncStorefrontProducts } from "@/lib/storefront";
import { getOrderAvailabilityStatus } from "@/lib/orders";
import {
  getNetworkAvailabilityState,
  getNetworkUnavailableReason,
  normalizeNetworkKey,
} from "@/lib/network-availability";
import { getNetworkValidity } from "@/lib/types";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Public lightweight live catalog + availability endpoint for storefronts.
 * Returns only public customer-facing fields (no cost/provider/internal data)
 * so open storefront tabs can sync price changes, store pauses/disables, and
 * frozen/unavailable networks in the background.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const networkParam = request.nextUrl.searchParams.get("network")?.trim().toUpperCase() || "";

    const [storefront, featureSetting, availability] = await Promise.all([
      prisma.storefront.findUnique({
        where: { slug },
        select: { id: true, name: true, status: true, isActive: true },
      }),
      prisma.systemSetting.findUnique({ where: { key: "storefront_feature_enabled" } }),
      getOrderAvailabilityStatus(),
    ]);

    const storefrontFeatureEnabled = featureSetting?.value !== "false";

    if (!storefront || storefront.status !== "ENABLED") {
      return NextResponse.json(
        {
          storeEnabled: false,
          storefrontFeatureEnabled,
          isActive: false,
          availability,
          reason: "This store is currently unavailable or has been disabled.",
          syncedAt: new Date().toISOString(),
          products: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!storefrontFeatureEnabled) {
      return NextResponse.json(
        {
          storeEnabled: true,
          storefrontFeatureEnabled: false,
          isActive: storefront.isActive,
          availability,
          reason: "Storefront ordering is currently paused for scheduled maintenance. Please check back soon.",
          syncedAt: new Date().toISOString(),
          products: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!availability.available) {
      return NextResponse.json(
        {
          storeEnabled: true,
          storefrontFeatureEnabled: true,
          isActive: storefront.isActive,
          availability,
          reason: availability.message || "Order processing is temporarily paused. Please try again later.",
          syncedAt: new Date().toISOString(),
          products: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!storefront.isActive) {
      return NextResponse.json(
        {
          storeEnabled: true,
          storefrontFeatureEnabled: true,
          isActive: false,
          availability,
          reason: `${storefront.name} is temporarily paused and not accepting new orders right now.`,
          syncedAt: new Date().toISOString(),
          products: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    await syncStorefrontProducts(storefront.id);

    const [rawProducts, validitySetting, { networks: networkMap, reasons: networkReasons }] =
      await Promise.all([
        prisma.storefrontProduct.findMany({
          where: {
            storefrontId: storefront.id,
            isActive: true,
            dataPackage: {
              active: true,
              ...(networkParam ? { network: networkParam } : {}),
            },
          },
          include: {
            dataPackage: {
              select: {
                id: true,
                gbAmount: true,
                name: true,
                network: true,
              },
            },
          },
        }),
        prisma.systemSetting.findUnique({ where: { key: "network_validity_labels" } }),
        getNetworkAvailabilityState(),
      ]);
    const products = rawProducts;

    let validityMap: Record<string, string> = {};
    if (validitySetting?.value) {
      try {
        const parsed = JSON.parse(validitySetting.value);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          validityMap = parsed as Record<string, string>;
        }
      } catch {
        // ignore invalid JSON
      }
    }

    const { getStorefrontPromoConfig, getEffectiveStorefrontPricePesewas } = await import(
      "@/lib/storefront-promo"
    );
    const promoConfig = await getStorefrontPromoConfig(storefront.id);

    products.sort(
      (a, b) =>
        a.dataPackage.network.localeCompare(b.dataPackage.network) ||
        a.dataPackage.gbAmount - b.dataPackage.gbAmount ||
        a.sellingPrice - b.sellingPrice
    );

    return NextResponse.json(
      {
        storeEnabled: true,
        storefrontFeatureEnabled: true,
        isActive: true,
        availability,
        networkAvailability: networkMap,
        networkReasons,
        reason: null,
        syncedAt: new Date().toISOString(),
        products: products.map((p) => {
          const netKey = normalizeNetworkKey(p.dataPackage.network);
          const available = networkMap[netKey] !== false;
          return {
            packageId: p.packageId,
            gbAmount: p.dataPackage.gbAmount,
            name: p.dataPackage.name,
            price: fromPesewas(
              getEffectiveStorefrontPricePesewas(p.sellingPrice, p.packageId, promoConfig)
            ),
            network: p.dataPackage.network,
            validity: getNetworkValidity(p.dataPackage.network, validityMap),
            available,
            unavailableReason: available
              ? null
              : getNetworkUnavailableReason(p.dataPackage.network, networkReasons),
          };
        }),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
