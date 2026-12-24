import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import {
  loadProviderPricingStore,
  normalizePricingNetwork,
  normalizePricingProvider,
  resolveOrderCostPrice,
} from "@/lib/provider-pricing";

type RangeMode = "daily" | "weekly" | "monthly" | "yearly";

function getDateBounds(range: RangeMode, dateStr?: string | null) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00.000Z`) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;

  const start = new Date(
    Date.UTC(safeBase.getUTCFullYear(), safeBase.getUTCMonth(), safeBase.getUTCDate(), 0, 0, 0, 0)
  );
  const end = new Date(start);

  if (range === "daily") {
    end.setUTCDate(end.getUTCDate() + 1);
  } else if (range === "weekly") {
    // Monday-based week
    const day = start.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    start.setUTCDate(start.getUTCDate() + diff);
    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate() + 7);
  } else if (range === "monthly") {
    start.setUTCDate(1);
    end.setTime(start.getTime());
    end.setUTCMonth(end.getUTCMonth() + 1);
  } else {
    start.setUTCMonth(0, 1);
    end.setTime(start.getTime());
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  }

  return {
    start,
    end,
    startDate: start.toISOString().slice(0, 10),
    endDate: new Date(end.getTime() - 1).toISOString().slice(0, 10),
  };
}

function getBucketKey(date: Date, range: RangeMode): string {
  if (range === "daily") {
    return `${String(date.getUTCHours()).padStart(2, "0")}:00`;
  }
  if (range === "yearly") {
    return date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  }
  return date.toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const rawRange = (searchParams.get("range") || "daily").toLowerCase();
    const range: RangeMode =
      rawRange === "weekly" || rawRange === "monthly" || rawRange === "yearly"
        ? rawRange
        : "daily";
    const dateParam = searchParams.get("date");
    const includePending = searchParams.get("includePending") === "true";

    const bounds = getDateBounds(range, dateParam);

    const statuses = includePending
      ? ["SUCCESS", "COMPLETED", "PROCESSING", "PENDING"]
      : ["SUCCESS", "COMPLETED"];

    const [orders, store, allPackages] = await Promise.all([
      prisma.order.findMany({
        where: {
          isSandbox: false,
          status: { in: statuses },
          createdAt: {
            gte: bounds.start,
            lt: bounds.end,
          },
        },
        select: {
          id: true,
          network: true,
          gbAmount: true,
          amount: true,
          provider: true,
          packageId: true,
          status: true,
          createdAt: true,
          affiliateCommissions: {
            where: { status: { not: "REVERSED" } },
            select: { amount: true },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      loadProviderPricingStore({ autoSyncStale: true }),
      prisma.dataPackage.findMany({
        select: { id: true, network: true, gbAmount: true },
      }),
    ]);

    const packageKeyFallback = new Map<string, number>();
    for (const pkg of allPackages) {
      const cost = store.packageCosts[pkg.id];
      if (typeof cost === "number" && Number.isFinite(cost)) {
        const gKey = Number.isInteger(pkg.gbAmount)
          ? String(pkg.gbAmount)
          : String(Math.round(pkg.gbAmount * 100) / 100);
        packageKeyFallback.set(`${normalizePricingNetwork(pkg.network)}:${gKey}`, cost);
      }
    }

    let totalOrders = 0;
    let totalGB = 0;
    let totalRevenue = 0;
    let pricedOrders = 0;
    let pricedRevenue = 0;
    let totalCost = 0;
    let unpricedOrders = 0;
    let unpricedRevenue = 0;
    let totalAffiliateComm = 0;

    type Agg = {
      key: string;
      orders: number;
      gb: number;
      revenue: number;
      cost: number;
      grossProfit: number;
      unpricedOrders: number;
    };

    const byNetwork = new Map<string, Agg>();
    const byProvider = new Map<string, Agg>();
    const byPackage = new Map<string, Agg & { network: string; gbAmount: number }>();
    const byBucket = new Map<string, Agg>();

    const touch = (map: Map<string, Agg>, key: string): Agg => {
      let row = map.get(key);
      if (!row) {
        row = { key, orders: 0, gb: 0, revenue: 0, cost: 0, grossProfit: 0, unpricedOrders: 0 };
        map.set(key, row);
      }
      return row;
    };

    for (const o of orders) {
      const rev = Number(o.amount) || 0;
      const gb = Number(o.gbAmount) || 0;
      const normNet = normalizePricingNetwork(o.network);
      const comm = (o.affiliateCommissions || []).reduce(
        (sum, c) => sum + (Number(c.amount) || 0),
        0
      );

      const resolved = resolveOrderCostPrice(o, store, packageKeyFallback);
      const normProv = resolved.effectiveProvider || normalizePricingProvider(o.provider);

      totalOrders += 1;
      totalGB += gb;
      totalRevenue += rev;
      totalAffiliateComm += comm;

      const netAgg = touch(byNetwork, normNet);
      const provAgg = touch(byProvider, normProv);
      const bucketAgg = touch(byBucket, getBucketKey(o.createdAt, range));

      const pkgKey = `${normNet} ${gb}GB`;
      let pkgAgg = byPackage.get(pkgKey);
      if (!pkgAgg) {
        pkgAgg = {
          key: pkgKey,
          network: normNet,
          gbAmount: gb,
          orders: 0,
          gb: 0,
          revenue: 0,
          cost: 0,
          grossProfit: 0,
          unpricedOrders: 0,
        };
        byPackage.set(pkgKey, pkgAgg);
      }

      for (const a of [netAgg, provAgg, bucketAgg, pkgAgg]) {
        a.orders += 1;
        a.gb += gb;
        a.revenue += rev;
      }

      if (resolved.costPrice !== null) {
        const profit = rev - resolved.costPrice;
        pricedOrders += 1;
        pricedRevenue += rev;
        totalCost += resolved.costPrice;
        for (const a of [netAgg, provAgg, bucketAgg, pkgAgg]) {
          a.cost += resolved.costPrice;
          a.grossProfit += profit;
        }
      } else {
        unpricedOrders += 1;
        unpricedRevenue += rev;
        for (const a of [netAgg, provAgg, bucketAgg, pkgAgg]) {
          a.unpricedOrders += 1;
        }
      }
    }

    const grossProfit = pricedRevenue - totalCost;
    const netProfit = grossProfit - totalAffiliateComm;
    const marginPercent = pricedRevenue > 0 ? (grossProfit / pricedRevenue) * 100 : 0;

    const finalize = (a: Agg) => ({
      ...a,
      gb: round2(a.gb),
      revenue: round2(a.revenue),
      cost: round2(a.cost),
      grossProfit: round2(a.grossProfit),
      marginPercent:
        a.revenue > 0 && a.orders > a.unpricedOrders
          ? round2((a.grossProfit / a.revenue) * 100)
          : 0,
    });

    return NextResponse.json({
      range,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      includePending,
      summary: {
        totalOrders,
        pricedOrders,
        unpricedOrders,
        totalGB: round2(totalGB),
        totalRevenue: round2(totalRevenue),
        pricedRevenue: round2(pricedRevenue),
        unpricedRevenue: round2(unpricedRevenue),
        totalCost: round2(totalCost),
        grossProfit: round2(grossProfit),
        totalAffiliateComm: round2(totalAffiliateComm),
        netProfit: round2(netProfit),
        marginPercent: round2(marginPercent),
      },
      byNetwork: Array.from(byNetwork.values())
        .map(finalize)
        .sort((a, b) => b.grossProfit - a.grossProfit || b.revenue - a.revenue),
      byProvider: Array.from(byProvider.values())
        .map(finalize)
        .sort((a, b) => b.grossProfit - a.grossProfit || b.revenue - a.revenue),
      byPackage: Array.from(byPackage.values())
        .map((p) => ({ ...finalize(p), network: p.network, gbAmount: p.gbAmount }))
        .sort((a, b) => b.grossProfit - a.grossProfit || b.orders - a.orders),
      timeline: Array.from(byBucket.values()).map(finalize),
      providerSync: {
        TOPUPGH: store.caches.TOPUPGH
          ? { updatedAt: store.caches.TOPUPGH.updatedAt, count: store.caches.TOPUPGH.items.length }
          : null,
        TSKCONNECT: store.caches.TSKCONNECT
          ? { updatedAt: store.caches.TSKCONNECT.updatedAt, count: store.caches.TSKCONNECT.items.length }
          : null,
        BIGWINDATA: store.caches.BIGWINDATA
          ? { updatedAt: store.caches.BIGWINDATA.updatedAt, count: store.caches.BIGWINDATA.items.length }
          : null,
        BIGWIN_TELECEL_MANUAL_COUNT: Object.keys(store.manual.BIGWIN_TELECEL || {}).length,
        GHCONNECT_MANUAL_COUNT: Object.keys(store.manual.GHCONNECT || {}).length,
        PACKAGE_MANUAL_COUNT: Object.keys(store.packageCosts || {}).length,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
