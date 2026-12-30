"use client";

import React, { useEffect, useState } from "react";
import { Gift, Save } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";

interface SpinCfg {
  enabled: boolean;
  distributeEnabled: boolean;
  ruleMode: "EVERY_N_ORDERS" | "PERIOD_COUNT";
  requiredOrders: number;
  windowDays: number;
}

export function StorefrontSpinConfigCard() {
  const { toast } = useToast();
  const [cfg, setCfg] = useState<SpinCfg>({
    enabled: false,
    distributeEnabled: false,
    ruleMode: "EVERY_N_ORDERS",
    requiredOrders: 5,
    windowDays: 7,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/storefront/spin-config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.config) setCfg(json.config);
      })
      .catch(() => null);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/storefront/spin-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save customer rewards settings.", "error");
        return;
      }
      toast("Customer Spin & Win & Promo Code settings saved!", "success");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="h-4 w-4 text-emerald-500" />
            Customer Spin &amp; Win &amp; Promo Codes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Control who qualifies for Spin &amp; Win after purchase (tracked by customer email) and/or distribute promo codes for your store.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save Rules"}
        </button>
      </div>

      {/* Two options */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setCfg((c) => ({ ...c, distributeEnabled: !c.distributeEnabled }))}
          className={cn(
            "rounded-2xl border p-4 text-left transition cursor-pointer space-y-1",
            cfg.distributeEnabled
              ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30"
              : "border-slate-200 dark:border-slate-700"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              1. Distribute Promo Codes
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                cfg.distributeEnabled
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
              )}
            >
              {cfg.distributeEnabled ? "ON" : "OFF"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Buy/share promo codes with customers so they can claim rewards on your store.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCfg((c) => ({ ...c, enabled: !c.enabled }))}
          className={cn(
            "rounded-2xl border p-4 text-left transition cursor-pointer space-y-1",
            cfg.enabled
              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
              : "border-slate-200 dark:border-slate-700"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              2. Post-Purchase Spin &amp; Win
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                cfg.enabled
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
              )}
            >
              {cfg.enabled ? "ON" : "OFF"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Only qualifying customers (verified by purchase email) unlock a spin after buying.
          </p>
        </button>
      </div>

      {/* Eligibility Rule */}
      {cfg.enabled && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Qualification Rule
            </label>
            <select
              value={cfg.ruleMode}
              onChange={(e) =>
                setCfg((c) => ({
                  ...c,
                  ruleMode: e.target.value === "PERIOD_COUNT" ? "PERIOD_COUNT" : "EVERY_N_ORDERS",
                }))
              }
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="EVERY_N_ORDERS">Every N purchases (e.g. 3/5/6)</option>
              <option value="PERIOD_COUNT">N purchases within X days</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Orders Required (e.g. 3, 5, 6)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={cfg.requiredOrders}
              onChange={(e) =>
                setCfg((c) => ({ ...c, requiredOrders: Math.max(1, Number(e.target.value) || 1) }))
              }
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          {cfg.ruleMode === "PERIOD_COUNT" && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Time Window (Days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={cfg.windowDays}
                onChange={(e) =>
                  setCfg((c) => ({ ...c, windowDays: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
