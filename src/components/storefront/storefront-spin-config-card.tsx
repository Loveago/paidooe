"use client";

import React, { useEffect, useState } from "react";
import { Gift, Save, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";

interface SpinCfg {
  enabled: boolean;
  distributeEnabled: boolean;
  ruleMode: "MIN_GB";
  minGbAmount: number;
  requiredOrders: number;
  windowDays: number;
}

const GB_PRESETS = [1, 2, 3, 5, 10] as const;

export function StorefrontSpinConfigCard() {
  const { toast } = useToast();
  const [adminSpinEnabled, setAdminSpinEnabled] = useState(true);
  const [cfg, setCfg] = useState<SpinCfg>({
    enabled: false,
    distributeEnabled: false,
    ruleMode: "MIN_GB",
    minGbAmount: 2,
    requiredOrders: 1,
    windowDays: 1,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/storefront/spin-config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.config) setCfg({ ...json.config, ruleMode: "MIN_GB", distributeEnabled: false });
        if (typeof json?.adminSpinEnabled === "boolean") {
          setAdminSpinEnabled(json.adminSpinEnabled);
        }
      })
      .catch(() => null);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/storefront/spin-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...cfg, ruleMode: "MIN_GB", distributeEnabled: false }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save Spin & Win settings.", "error");
        return;
      }
      toast("Post-Purchase Spin & Win settings saved!", "success");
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
            Post-Purchase Spin &amp; Win
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            When enabled, buyers who purchase a qualifying bundle size immediately unlock a free Spin &amp; Win right on their order receipt page.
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

      {!adminSpinEnabled && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Global Spin &amp; Win is currently paused by the administrator. Your settings will automatically go live once the admin turns it back ON.
          </span>
        </div>
      )}

      {/* ON / OFF toggle */}
      <button
        type="button"
        onClick={() => setCfg((c) => ({ ...c, enabled: !c.enabled, ruleMode: "MIN_GB", distributeEnabled: false }))}
        className={cn(
          "w-full rounded-2xl border p-4 text-left transition cursor-pointer space-y-1",
          cfg.enabled
            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
            : "border-slate-200 dark:border-slate-700"
        )}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Enable Storefront Spin &amp; Win
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
              cfg.enabled
                ? "bg-emerald-600 text-white"
                : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
            )}
          >
            {cfg.enabled ? "ON" : "OFF"}
          </span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Shows a notice banner on your storefront and unlocks a free spin on qualifying order receipts (1 spin per order).
        </p>
      </button>

      {/* Gigabyte Condition (MIN_GB) */}
      {cfg.enabled && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            Minimum Bundle Size to Unlock Spin &amp; Win
          </p>
          <div className="flex flex-wrap gap-2">
            {GB_PRESETS.map((gb) => (
              <button
                key={gb}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, minGbAmount: gb }))}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition",
                  cfg.minGbAmount === gb
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                )}
              >
                {gb} GB+
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Any customer who buys <strong>{cfg.minGbAmount} GB or more</strong> in a single order immediately unlocks <strong>1 free Spin &amp; Win</strong> on their receipt page.
          </p>
        </div>
      )}
    </div>
  );
}
