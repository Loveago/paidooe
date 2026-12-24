"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Loader2, TrendingUp } from "lucide-react";
import { formatGHS } from "@/lib/types";

type RangeMode = "daily" | "weekly" | "monthly" | "yearly";

interface ProfitSummaryResp {
  startDate: string;
  endDate: string;
  summary: {
    totalOrders: number;
    pricedOrders: number;
    unpricedOrders: number;
    totalGB: number;
    totalRevenue: number;
    totalCost: number;
    grossProfit: number;
    totalAffiliateComm: number;
    netProfit: number;
    marginPercent: number;
  };
}

export function ReportsProfitCard() {
  const [range, setRange] = React.useState<RangeMode>("daily");
  const [date, setDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = React.useState<ProfitSummaryResp | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/admin/profits?range=${range}&date=${encodeURIComponent(date)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.summary) setData(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, date]);

  const s = data?.summary;

  return (
    <div className="rounded-3xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <TrendingUp className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Profit &amp; Cost Overview
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {data
                ? `${range.charAt(0).toUpperCase() + range.slice(1)} · ${data.startDate === data.endDate ? data.startDate : `${data.startDate} → ${data.endDate}`}`
                : "Actual order selling price minus supplier cost price"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5">
            {(["daily", "weekly", "monthly", "yearly"] as RangeMode[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                  range === r
                    ? "bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px] font-mono"
          />

          <Link
            href="/admin/profits"
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition"
          >
            Full Breakdown <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> Calculating profits…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Net Profit
              </p>
              <p className="mt-1 text-lg font-black font-mono text-emerald-700 dark:text-emerald-300">
                {s ? formatGHS(s.netProfit) : "—"}
              </p>
              <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                After commissions
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Gross Profit
              </p>
              <p className="mt-1 text-lg font-black font-mono text-slate-900 dark:text-white">
                {s ? formatGHS(s.grossProfit) : "—"}
              </p>
              <p className="text-[10px] text-slate-500">
                {s ? `${s.marginPercent.toFixed(1)}% margin` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Revenue (Charged)
              </p>
              <p className="mt-1 text-lg font-black font-mono text-slate-900 dark:text-white">
                {s ? formatGHS(s.totalRevenue) : "—"}
              </p>
              <p className="text-[10px] text-slate-500">
                {s ? `${s.totalOrders} orders · ${s.totalGB.toFixed(1)} GB` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Provider Cost
              </p>
              <p className="mt-1 text-lg font-black font-mono text-slate-700 dark:text-slate-200">
                {s ? formatGHS(s.totalCost) : "—"}
              </p>
              <p className="text-[10px] text-slate-500">
                {s ? `${s.pricedOrders} priced` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Affiliate Comm.
              </p>
              <p className="mt-1 text-lg font-black font-mono text-amber-600 dark:text-amber-400">
                {s ? formatGHS(s.totalAffiliateComm) : "—"}
              </p>
              <p className="text-[10px] text-slate-500">Partner payouts</p>
            </div>
          </div>

          {s && s.unpricedOrders > 0 && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                <strong>{s.unpricedOrders}</strong> unpriced order{s.unpricedOrders === 1 ? "" : "s"} excluded from margin.{" "}
                <Link href="/admin/profits" className="underline font-bold">
                  Sync API prices or set missing costs
                </Link>
                .
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
