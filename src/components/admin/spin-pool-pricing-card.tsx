"use client";

import React, { useEffect, useState } from "react";
import { Save, Disc, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";

const SIZES = [1, 2, 3, 4, 5, 10] as const;

interface SizeConfig {
  priceGhs: number;
  enabled: boolean;
}

interface PoolSummary {
  storefrontId: string;
  storeName: string;
  slug: string;
  owner: string;
  totalPurchased: number;
  remaining: number;
  reserved: number;
  claimed: number;
  totalSpentGhs: number;
  sizes: Array<{
    gbAmount: number;
    remaining: number;
    reserved: number;
    claimed: number;
    totalPurchased: number;
  }>;
}

export function AdminSpinPoolPricingCard() {
  const { toast } = useToast();
  const [unitPrices, setUnitPrices] = useState<Record<number, SizeConfig>>({
    1: { priceGhs: 3.8, enabled: true },
    2: { priceGhs: 7.6, enabled: true },
    3: { priceGhs: 11.4, enabled: true },
    4: { priceGhs: 15.2, enabled: true },
    5: { priceGhs: 19.0, enabled: true },
    10: { priceGhs: 37.5, enabled: true },
  });
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({
    1: "3.80",
    2: "7.60",
    3: "11.40",
    4: "15.20",
    5: "19.00",
    10: "37.50",
  });
  const [winChance, setWinChance] = useState("35");
  const [pools, setPools] = useState<PoolSummary[]>([]);
  const [saving, setSaving] = useState(false);
  const [showPools, setShowPools] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/admin/free-data/spin-pricing", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.config?.unitPrices) {
        setUnitPrices(json.config.unitPrices);
        const drafts: Record<number, string> = {};
        for (const gb of SIZES) {
          drafts[gb] = Number(json.config.unitPrices[gb]?.priceGhs ?? 0).toFixed(2);
        }
        setPriceDrafts(drafts);
      }
      if (typeof json.config?.winChancePercent === "number") {
        setWinChance(String(json.config.winChancePercent));
      }
      if (Array.isArray(json.pools)) setPools(json.pools);
    } catch {
      // non-blocking
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payloadPrices: Record<string, SizeConfig> = {};
      for (const gb of SIZES) {
        const num = parseFloat(priceDrafts[gb] || "0");
        payloadPrices[String(gb)] = {
          priceGhs: Number.isFinite(num) && num > 0 ? num : unitPrices[gb].priceGhs,
          enabled: unitPrices[gb]?.enabled !== false,
        };
      }
      const winNum = Math.max(1, Math.min(95, parseFloat(winChance) || 35));
      const res = await fetch("/api/admin/free-data/spin-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitPrices: payloadPrices, winChancePercent: winNum }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save prize pricing.", "error");
        return;
      }
      setWinChance(String(json.config?.winChancePercent ?? winNum));
      toast(json.message || "Storefront Spin pricing saved!", "success");
      void load();
    } finally {
      setSaving(false);
    }
  };

  const parsedWin = Math.max(1, Math.min(95, parseFloat(winChance) || 35));

  return (
    <div className="rounded-2xl border border-indigo-200/80 bg-white p-5 dark:border-indigo-900/50 dark:bg-slate-900 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Disc className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Storefront Spin &amp; Win Prize Pool Pricing
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Set unit prices agents pay to stock their own Spin &amp; Win wheel (non-refundable). Default win rate is 35% Win / 65% No Win.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save Prize Pricing"}
        </button>
      </div>

      {/* Overall Win Rate */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Overall Win Rate (%):
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={winChance}
            onChange={(e) => setWinChance(e.target.value.replace(/[^0-9.]/g, ""))}
            className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          {parsedWin}% Win
        </span>
        <span className="text-[11px] text-slate-400">·</span>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {(100 - parsedWin).toFixed(parsedWin % 1 === 0 ? 0 : 1)}% No Win (1 GB favored highest when stocked)
        </span>
      </div>

      {/* Per-size price grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {SIZES.map((gb) => {
          const cfg = unitPrices[gb] ?? { priceGhs: 0, enabled: true };
          return (
            <div
              key={gb}
              className={cn(
                "rounded-xl border p-3 space-y-2 transition",
                cfg.enabled
                  ? "border-indigo-200 bg-indigo-50/40 dark:border-indigo-800/60 dark:bg-indigo-950/20"
                  : "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-950"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {gb} GB
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setUnitPrices((prev) => ({
                      ...prev,
                      [gb]: { ...cfg, enabled: !cfg.enabled },
                    }))
                  }
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[9px] font-bold cursor-pointer",
                    cfg.enabled
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-300 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                  )}
                >
                  {cfg.enabled ? "ON" : "OFF"}
                </button>
              </div>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                  ₵
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={priceDrafts[gb] ?? ""}
                  onChange={(e) =>
                    setPriceDrafts((prev) => ({
                      ...prev,
                      [gb]: e.target.value.replace(/[^0-9.]/g, ""),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-5 pr-2 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible Storefront Prize Pools Overview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPools((v) => !v)}
          className="flex w-full items-center justify-between bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
        >
          <span>Agent Prize Pools Overview ({pools.length} store{pools.length === 1 ? "" : "s"})</span>
          {showPools ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showPools &&
          (pools.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No agents have purchased Spin &amp; Win prize pools yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-2">Storefront</th>
                    <th className="px-4 py-2 text-right">Available</th>
                    <th className="px-4 py-2 text-right">Unclaimed</th>
                    <th className="px-4 py-2 text-right">Claimed</th>
                    <th className="px-4 py-2 text-right">Total Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pools.map((p) => (
                    <tr key={p.storefrontId}>
                      <td className="px-4 py-2">
                        <p className="font-bold text-slate-900 dark:text-white">{p.storeName}</p>
                        <p className="text-[10px] text-slate-400">
                          {p.owner} · /{p.slug}
                        </p>
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-bold text-emerald-600">
                        {p.remaining}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-amber-600">
                        {p.reserved}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-indigo-600">
                        {p.claimed}
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-bold">
                        GHS {p.totalSpentGhs.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </div>
    </div>
  );
}
