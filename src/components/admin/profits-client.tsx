"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Coins,
  ExternalLink,
  Loader2,
  Package,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { PageHeader } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { formatGHS } from "@/lib/types";

type RangeMode = "daily" | "weekly" | "monthly" | "yearly";
type BreakdownTab = "network" | "provider" | "package" | "prices";

interface AggRow {
  key: string;
  orders: number;
  gb: number;
  revenue: number;
  cost: number;
  grossProfit: number;
  unpricedOrders: number;
  marginPercent: number;
  network?: string;
  gbAmount?: number;
}

interface ProfitResponse {
  range: RangeMode;
  startDate: string;
  endDate: string;
  includePending: boolean;
  summary: {
    totalOrders: number;
    pricedOrders: number;
    unpricedOrders: number;
    totalGB: number;
    totalRevenue: number;
    pricedRevenue: number;
    unpricedRevenue: number;
    totalCost: number;
    grossProfit: number;
    totalAffiliateComm: number;
    netProfit: number;
    marginPercent: number;
  };
  byNetwork: AggRow[];
  byProvider: AggRow[];
  byPackage: AggRow[];
  timeline: AggRow[];
  providerSync: {
    TOPUPGH: { updatedAt: string; count: number } | null;
    TSKCONNECT: { updatedAt: string; count: number } | null;
    BIGWINDATA: { updatedAt: string; count: number } | null;
    BIGWIN_TELECEL_MANUAL_COUNT: number;
    GHCONNECT_MANUAL_COUNT: number;
    PACKAGE_MANUAL_COUNT: number;
  };
}

interface CachedPriceItem {
  network: string;
  gb: number;
  price: number;
  label?: string;
}

interface PricingStoreResp {
  caches: Record<
    "TOPUPGH" | "TSKCONNECT" | "BIGWINDATA",
    { updatedAt: string; items: CachedPriceItem[] } | null
  >;
  manual: Record<"BIGWIN_TELECEL" | "GHCONNECT", Record<string, number>>;
  packageCosts: Record<string, number>;
}

function shiftDate(dateStr: string, range: RangeMode, dir: -1 | 1): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (range === "daily") d.setUTCDate(d.getUTCDate() + dir);
  else if (range === "weekly") d.setUTCDate(d.getUTCDate() + dir * 7);
  else if (range === "monthly") d.setUTCMonth(d.getUTCMonth() + dir);
  else d.setUTCFullYear(d.getUTCFullYear() + dir);
  return d.toISOString().slice(0, 10);
}

function formatRangeLabel(range: RangeMode, startDate: string, endDate: string): string {
  const s = new Date(`${startDate}T00:00:00.000Z`);
  if (range === "daily") {
    return s.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  if (range === "weekly") {
    const e = new Date(`${endDate}T00:00:00.000Z`);
    return `${s.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – ${e.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
  }
  if (range === "monthly") {
    return s.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  }
  return String(s.getUTCFullYear());
}

export function ProfitsClient() {
  const { toast } = useToast();
  const [range, setRange] = React.useState<RangeMode>("daily");
  const [anchorDate, setAnchorDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [includePending, setIncludePending] = React.useState(false);
  const [tab, setTab] = React.useState<BreakdownTab>("network");
  const [data, setData] = React.useState<ProfitResponse | null>(null);
  const [pricingStore, setPricingStore] = React.useState<PricingStoreResp | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState<string | null>(null);

  const loadProfits = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        range,
        date: anchorDate,
        includePending: String(includePending),
      });
      const res = await fetch(`/api/admin/profits?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load profit data");
      setData(await res.json());
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load profits", "error");
    } finally {
      setLoading(false);
    }
  }, [range, anchorDate, includePending, toast]);

  const loadPricingStore = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/provider-pricing", { cache: "no-store" });
      if (res.ok) setPricingStore(await res.json());
    } catch {}
  }, []);

  React.useEffect(() => {
    loadProfits();
  }, [loadProfits]);

  React.useEffect(() => {
    if (tab === "prices" && !pricingStore) {
      loadPricingStore();
    }
  }, [tab, pricingStore, loadPricingStore]);

  const syncPrices = async (provider: "ALL" | "TOPUPGH" | "TSKCONNECT" | "BIGWINDATA") => {
    setSyncing(provider);
    try {
      const res = await fetch("/api/admin/provider-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      const summaryParts: string[] = [];
      for (const [k, v] of Object.entries(json.results || {}) as Array<
        [string, { ok: boolean; count: number; error?: string }]
      >) {
        summaryParts.push(v.ok ? `${k}: ${v.count} prices` : `${k}: ${v.error || "failed"}`);
      }
      toast(summaryParts.join(" · ") || "Prices synced", "success");
      await Promise.all([loadProfits(), loadPricingStore()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Sync failed", "error");
    } finally {
      setSyncing(null);
    }
  };

  const s = data?.summary;
  const maxProfitAbs = Math.max(
    1,
    ...(data?.timeline || []).map((t) => Math.max(Math.abs(t.grossProfit), t.revenue))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profit Analytics"
        description="Automatic profit calculation: actual order selling price minus supplier cost price."
        actions={
          <Button
            type="button"
            onClick={() => syncPrices("ALL")}
            disabled={syncing !== null}
            className="bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs cursor-pointer"
          >
            {syncing === "ALL" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Syncing…
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Sync API Prices
              </>
            )}
          </Button>
        }
      />

      {/* Range & Date Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {(["daily", "weekly", "monthly", "yearly"] as RangeMode[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition cursor-pointer ${
                range === r
                  ? "bg-white dark:bg-slate-950 text-brand-600 dark:text-brand-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-1 py-0.5">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftDate(d, range, -1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-bold min-w-[130px] text-center">
              {data ? formatRangeLabel(range, data.startDate, data.endDate) : anchorDate}
            </span>
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftDate(d, range, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <input
            type="date"
            value={anchorDate}
            onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono"
          />

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer pl-1">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="rounded border-slate-300"
            />
            Include Pending/Processing
          </label>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <KpiCard
          label="Net Profit"
          value={s ? formatGHS(s.netProfit) : "—"}
          sub={s ? `After ${formatGHS(s.totalAffiliateComm)} comm.` : undefined}
          accent="text-emerald-600 dark:text-emerald-400"
          highlight
        />
        <KpiCard
          label="Gross Profit"
          value={s ? formatGHS(s.grossProfit) : "—"}
          sub={s ? `${s.marginPercent.toFixed(1)}% margin` : undefined}
          accent="text-emerald-700 dark:text-emerald-400"
        />
        <KpiCard
          label="Revenue (Charged)"
          value={s ? formatGHS(s.totalRevenue) : "—"}
          sub={s ? `${s.totalOrders} orders` : undefined}
        />
        <KpiCard
          label="Provider Cost"
          value={s ? formatGHS(s.totalCost) : "—"}
          sub={s ? `${s.pricedOrders} priced` : undefined}
          accent="text-slate-700 dark:text-slate-200"
        />
        <KpiCard
          label="Affiliate Comm."
          value={s ? formatGHS(s.totalAffiliateComm) : "—"}
          sub="Partner payouts"
          accent="text-amber-600 dark:text-amber-400"
        />
        <KpiCard
          label="Volume Sold"
          value={s ? `${s.totalGB.toFixed(1)} GB` : "—"}
          sub={s && s.unpricedOrders > 0 ? `${s.unpricedOrders} unpriced` : "All priced"}
          accent="text-brand-600 dark:text-brand-400"
        />
      </div>

      {/* Unpriced Warning */}
      {s && s.unpricedOrders > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <p>
              <strong>{s.unpricedOrders}</strong> order{s.unpricedOrders === 1 ? "" : "s"} ({formatGHS(s.unpricedRevenue)}) did not match any cost price yet and were excluded from margin so profit isn&apos;t inflated.
              Sync API prices, set manual rates for BigWin Portal / GHConnect in{" "}
              <Link href="/admin/settings" className="underline font-bold">
                Settings → Order Processing APIs
              </Link>
              , or add fallback costs on{" "}
              <Link href="/admin/packages" className="underline font-bold">
                Packages
              </Link>
              .
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => syncPrices("ALL")}
            disabled={syncing !== null}
            className="shrink-0 text-xs font-bold border-amber-400 bg-white dark:bg-slate-900 cursor-pointer"
          >
            Sync Now
          </Button>
        </div>
      )}

      {/* Trend Bars */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Revenue &amp; Gross Profit Trend
            </h2>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-500" /> Revenue
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Profit
            </span>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          </div>
        ) : !data || data.timeline.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No matching orders in this period.
          </p>
        ) : (
          <div className="flex items-end gap-2 overflow-x-auto pb-2 min-h-[160px]">
            {data.timeline.map((bucket) => {
              const revH = Math.max(4, Math.round((bucket.revenue / maxProfitAbs) * 120));
              const profH = Math.max(
                bucket.grossProfit === 0 ? 0 : 4,
                Math.round((Math.abs(bucket.grossProfit) / maxProfitAbs) * 120)
              );
              return (
                <div
                  key={bucket.key}
                  className="flex flex-col items-center gap-1.5 min-w-[42px] flex-1"
                  title={`${bucket.key}: Rev ${formatGHS(bucket.revenue)} | Profit ${formatGHS(bucket.grossProfit)} (${bucket.orders} orders)`}
                >
                  <div className="flex items-end gap-1 h-[128px]">
                    <div
                      className="w-3 rounded-t bg-indigo-500/80"
                      style={{ height: `${revH}px` }}
                    />
                    <div
                      className={`w-3 rounded-t ${bucket.grossProfit < 0 ? "bg-rose-500" : "bg-emerald-500"}`}
                      style={{ height: `${profH}px` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap">
                    {bucket.key.length === 10 ? bucket.key.slice(5) : bucket.key}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Breakdown Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
          {(
            [
              { id: "network", label: "By Network" },
              { id: "provider", label: "By Provider" },
              { id: "package", label: "By Package Size" },
              { id: "prices", label: "Provider Price Lists" },
            ] as Array<{ id: BreakdownTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "network" && <BreakdownTable title="Network" rows={data?.byNetwork || []} />}
        {tab === "provider" && <BreakdownTable title="Provider" rows={data?.byProvider || []} />}
        {tab === "package" && <BreakdownTable title="Package" rows={data?.byPackage || []} />}

        {tab === "prices" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(["TOPUPGH", "TSKCONNECT", "BIGWINDATA"] as const).map((prov) => {
                const cache = pricingStore?.caches?.[prov];
                return (
                  <div
                    key={prov}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold">{prov}</h3>
                        <p className="text-[11px] text-slate-500">
                          Auto-fetched API price list
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold">
                        {cache ? `${cache.items.length} items` : "Not synced"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Last synced:{" "}
                      {cache?.updatedAt ? new Date(cache.updatedAt).toLocaleString() : "Never"}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => syncPrices(prov)}
                      disabled={syncing !== null}
                      className="w-full text-xs font-bold cursor-pointer"
                    >
                      {syncing === prov ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      )}
                      Sync {prov}
                    </Button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <ManualSourceCard
                title="BigWin Portal (Manual)"
                subtitle="Configured in Order Processing APIs"
                count={data?.providerSync.BIGWIN_TELECEL_MANUAL_COUNT ?? 0}
                href="/admin/settings"
                linkLabel="Edit in Settings"
              />
              <ManualSourceCard
                title="GHConnect (Manual)"
                subtitle="Configured in Order Processing APIs"
                count={data?.providerSync.GHCONNECT_MANUAL_COUNT ?? 0}
                href="/admin/settings"
                linkLabel="Edit in Settings"
              />
              <ManualSourceCard
                title="Package Fallback Costs"
                subtitle="Used for manual fulfillment & fallback"
                count={data?.providerSync.PACKAGE_MANUAL_COUNT ?? 0}
                href="/admin/packages"
                linkLabel="Edit on Packages"
              />
            </div>

            {pricingStore && (
              <div className="space-y-4">
                {(["TOPUPGH", "TSKCONNECT", "BIGWINDATA"] as const).map((prov) => {
                  const cache = pricingStore.caches?.[prov];
                  if (!cache || cache.items.length === 0) return null;
                  return (
                    <div
                      key={`tbl-${prov}`}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
                        <span className="text-xs font-bold flex items-center gap-1.5">
                          <Coins className="h-3.5 w-3.5 text-brand-600" />
                          {prov} Cached Cost Prices ({cache.items.length})
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {new Date(cache.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-[280px]">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                              <th className="px-4 py-2 font-semibold">Network</th>
                              <th className="px-4 py-2 font-semibold">Size</th>
                              <th className="px-4 py-2 font-semibold">Cost Price</th>
                              <th className="px-4 py-2 font-semibold">Provider Label</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {cache.items.map((item, idx) => (
                              <tr key={`${prov}-${item.network}-${item.gb}-${idx}`}>
                                <td className="px-4 py-2 font-semibold">{item.network}</td>
                                <td className="px-4 py-2 font-mono">{item.gb} GB</td>
                                <td className="px-4 py-2 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                  {formatGHS(item.price)}
                                </td>
                                <td className="px-4 py-2 text-slate-500">{item.label || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent = "text-slate-900 dark:text-white",
  highlight = false,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 space-y-1 ${
        highlight
          ? "border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/60 dark:bg-emerald-950/25"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      }`}
    >
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-lg font-black font-mono tracking-tight ${accent}`}>{value}</p>
      {sub && <p className="text-[11px] text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  );
}

function BreakdownTable({ title, rows }: { title: string; rows: AggRow[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-slate-500">
              <th className="px-4 py-3 font-semibold">{title}</th>
              <th className="px-4 py-3 font-semibold text-right">Orders</th>
              <th className="px-4 py-3 font-semibold text-right">Total GB</th>
              <th className="px-4 py-3 font-semibold text-right">Revenue</th>
              <th className="px-4 py-3 font-semibold text-right">Cost</th>
              <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
              <th className="px-4 py-3 font-semibold text-right">Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No data for this range.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-bold whitespace-nowrap">
                    {r.key}
                    {r.unpricedOrders > 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-bold">
                        {r.unpricedOrders} unpriced
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.orders}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.gb.toFixed(1)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatGHS(r.revenue)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                    {formatGHS(r.cost)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-bold ${
                      r.grossProfit < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatGHS(r.grossProfit)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.marginPercent.toFixed(1)}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ManualSourceCard({
  title,
  subtitle,
  count,
  href,
  linkLabel,
}: {
  title: string;
  subtitle: string;
  count: number;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Package className="h-3.5 w-3.5 text-slate-400" />
            {title}
          </h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 text-[10px] font-bold">
          {count} set
        </span>
      </div>
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
      >
        {linkLabel} <ExternalLink className="h-3 w-3" />
      </Link>
    </div>
  );
}
