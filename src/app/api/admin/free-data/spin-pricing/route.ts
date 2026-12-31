import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  getStorefrontSpinPricingConfig,
  saveStorefrontSpinPricingConfig,
} from "@/lib/storefront-spin";

export async function GET() {
  try {
    await requireAdmin();
    const [config, stockRows, purchases] = await Promise.all([
      getStorefrontSpinPricingConfig(),
      prisma.storefrontSpinStock.findMany({
        orderBy: [{ storefrontId: "asc" }, { gbAmount: "asc" }],
      }),
      prisma.storefrontSpinPurchase.findMany({
        where: { status: "COMPLETED" },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const sfIds = Array.from(
      new Set([
        ...stockRows.map((s) => s.storefrontId),
        ...purchases.map((p) => p.storefrontId),
      ])
    );
    const storefronts = sfIds.length
      ? await prisma.storefront.findMany({
          where: { id: { in: sfIds } },
          select: { id: true, name: true, slug: true, user: { select: { name: true, email: true } } },
        })
      : [];
    const sfMap = new Map(storefronts.map((s) => [s.id, s]));

    // Aggregate per storefront
    const poolByStore = new Map<
      string,
      {
        storefrontId: string;
        storeName: string;
        slug: string;
        owner: string;
        totalPurchased: number;
        remaining: number;
        reserved: number;
        claimed: number;
        totalSpentGhs: number;
        sizes: Array<{ gbAmount: number; remaining: number; reserved: number; claimed: number; totalPurchased: number }>;
      }
    >();

    for (const s of stockRows) {
      const sf = sfMap.get(s.storefrontId);
      const entry =
        poolByStore.get(s.storefrontId) ?? {
          storefrontId: s.storefrontId,
          storeName: sf?.name || "Unknown Store",
          slug: sf?.slug || "",
          owner: sf?.user?.name || sf?.user?.email || "",
          totalPurchased: 0,
          remaining: 0,
          reserved: 0,
          claimed: 0,
          totalSpentGhs: 0,
          sizes: [],
        };
      entry.totalPurchased += s.totalPurchased;
      entry.remaining += s.remaining;
      entry.reserved += s.reserved;
      entry.claimed += s.claimed;
      entry.sizes.push({
        gbAmount: s.gbAmount,
        remaining: s.remaining,
        reserved: s.reserved,
        claimed: s.claimed,
        totalPurchased: s.totalPurchased,
      });
      poolByStore.set(s.storefrontId, entry);
    }

    for (const p of purchases) {
      const entry = poolByStore.get(p.storefrontId);
      if (entry) {
        entry.totalSpentGhs = Math.round((entry.totalSpentGhs + p.totalAmountGhs) * 100) / 100;
      }
    }

    return NextResponse.json({
      config,
      pools: Array.from(poolByStore.values()).sort((a, b) => b.totalSpentGhs - a.totalSpentGhs),
      recentPurchases: purchases.slice(0, 25).map((p) => {
        const sf = sfMap.get(p.storefrontId);
        return {
          id: p.id,
          storeName: sf?.name || "Unknown Store",
          slug: sf?.slug || "",
          paymentMethod: p.paymentMethod,
          totalAmountGhs: p.totalAmountGhs,
          reference: p.reference,
          itemsJson: p.itemsJson,
          createdAt: p.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const saved = await saveStorefrontSpinPricingConfig({
      unitPrices: body?.unitPrices,
      winChancePercent: body?.winChancePercent,
    });
    return NextResponse.json({
      success: true,
      config: saved,
      message: `Saved Storefront Spin prices & ${saved.winChancePercent}% overall win rate!`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
