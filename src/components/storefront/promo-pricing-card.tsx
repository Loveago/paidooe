"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Tag, Save, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface PromoPkg {
  id: string;
  network: string;
  gbAmount: number;
  name: string;
  cost: number; // GHS
}

export function PromoPricingCard({ packages }: { packages: PromoPkg[] }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [showCountdown, setShowCountdown] = useState(false);
  const [promoTitle, setPromoTitle] = useState("Promo — limited time!");
  const [promoSubtitle, setPromoSubtitle] = useState("");
  const [promoEndsAt, setPromoEndsAt] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [network, setNetwork] = useState("MTN");
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    fetch("/api/storefront/promo-pricing", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) {
          setEnabled(Boolean(json.enabled));
          setShowCountdown(Boolean(json.showCountdown));
          if (json.promoTitle) setPromoTitle(String(json.promoTitle));
          if (typeof json.promoSubtitle === "string") setPromoSubtitle(json.promoSubtitle);
          if (json.promoEndsAt) setPromoEndsAt(String(json.promoEndsAt).slice(0, 16));
          const map: Record<string, string> = {};
          if (json.pricesGHS && typeof json.pricesGHS === "object") {
            for (const [k, v] of Object.entries(json.pricesGHS)) {
              map[k] = Number(v).toFixed(2);
            }
          }
          setDrafts(map);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async () => {
    const next = !enabled;
    setToggling(true);
    try {
      const res = await fetch("/api/storefront/promo-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) {
        toast("Failed to toggle promo pricing.", "error");
        return;
      }
      setEnabled(next);
      toast(
        next
          ? "Promo Pricing is now ON — your storefront uses promo prices!"
          : "Promo Pricing is now OFF — regular prices are active.",
        "success"
      );
      if (next) setExpanded(true);
    } finally {
      setToggling(false);
    }
  };

  const handleSavePrices = async () => {
    setSaving(true);
    try {
      const pricesGHS: Record<string, number | null> = {};
      for (const pkg of packages) {
        const raw = (drafts[pkg.id] || "").trim();
        if (!raw) {
          pricesGHS[pkg.id] = null;
          continue;
        }
        const num = parseFloat(raw);
        if (isNaN(num) || num < 0) continue;
        if (num > 0 && num < pkg.cost) {
          toast(`${pkg.name}: promo price cannot be below your cost (GHS ${pkg.cost.toFixed(2)}).`, "error");
          setSaving(false);
          return;
        }
        pricesGHS[pkg.id] = num === 0 ? null : num;
      }

      const res = await fetch("/api/storefront/promo-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          pricesGHS,
          showCountdown,
          promoTitle: promoTitle.trim(),
          promoSubtitle: promoSubtitle.trim(),
          promoEndsAt: promoEndsAt ? new Date(promoEndsAt).toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save promo prices.", "error");
        return;
      }
      toast("Promo Pricing profile saved!", "success");
    } finally {
      setSaving(false);
    }
  };

  const networks = useMemo(
    () => Array.from(new Set(packages.map((p) => p.network.toUpperCase()))),
    [packages]
  );

  const visiblePackages = useMemo(
    () =>
      packages
        .filter((p) => p.network.toUpperCase() === network)
        .sort((a, b) => a.gbAmount - b.gbAmount),
    [packages, network]
  );

  const configuredCount = useMemo(
    () => Object.values(drafts).filter((v) => v && parseFloat(v) > 0).length,
    [drafts]
  );

  return (
    <div
      className={cn(
        "rounded-3xl border bg-white dark:bg-[#0b1322] shadow-xl overflow-hidden transition-colors",
        enabled
          ? "border-emerald-400 dark:border-emerald-500/60"
          : "border-slate-200 dark:border-[#162740]"
      )}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
              enabled
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
            )}
          >
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Promo Pricing Profile
              </h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider",
                  enabled
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                )}
              >
                {enabled ? "Active · Overriding Storefront" : "OFF (Default)"}
              </span>
              {configuredCount > 0 && (
                <span className="text-[11px] font-mono text-slate-400">
                  {configuredCount} set
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Set temporary promo prices here. Turn <strong>ON</strong> to override your regular storefront prices instantly — turn <strong>OFF</strong> anytime to revert.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={loading || toggling}
            role="switch"
            aria-checked={enabled}
            onClick={handleToggle}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-50",
              enabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            )}
          >
            <span
              className={cn(
                "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                  enabled ? "translate-x-4.5" : "translate-x-1"
                )}
              />
            </span>
            <span>{enabled ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>{expanded ? "Hide" : "Edit Prices"}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Simple Price Grid */}
      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#070d18]/60 p-5 space-y-4">
          {loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="h-6 w-6 text-indigo-600" />
            </div>
          ) : (
            <>
              {/* Promo Countdown Timeline Controls */}
              <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Promo Countdown Timeline (Storefront)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Choose whether customers visiting your store see the live countdown timer.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showCountdown}
                    onClick={() => setShowCountdown((v) => !v)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[11px] font-bold cursor-pointer transition",
                      showCountdown
                        ? "border-rose-500 bg-rose-600 text-white"
                        : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    )}
                  >
                    {showCountdown ? "Countdown: VISIBLE" : "Countdown: HIDDEN"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder="e.g. December Promo — limited time!"
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="datetime-local"
                    value={promoEndsAt}
                    onChange={(e) => setPromoEndsAt(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={promoSubtitle}
                    onChange={(e) => setPromoSubtitle(e.target.value)}
                    placeholder="Optional subtitle message..."
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {networks.map((net) => (
                    <button
                      key={net}
                      type="button"
                      onClick={() => setNetwork(net)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer",
                        network === net
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      )}
                    >
                      {net}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePrices}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save Promo Prices"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {visiblePackages.map((pkg) => {
                  const val = drafts[pkg.id] ?? "";
                  const num = parseFloat(val);
                  const profit =
                    val && Number.isFinite(num)
                      ? Math.round((num - pkg.cost) * 100) / 100
                      : null;

                  return (
                    <div
                      key={pkg.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-[#0b1322]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {pkg.gbAmount} GB
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          Cost: {pkg.cost.toFixed(2)}
                        </span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-bold text-slate-400">
                          GHS
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min={pkg.cost}
                          value={val}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [pkg.id]: e.target.value }))
                          }
                          placeholder="Leave blank"
                          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-2.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                      </div>
                      {profit !== null && (
                        <p
                          className={cn(
                            "text-[10px] font-mono font-bold",
                            profit < 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {profit < 0
                            ? `Below cost: -${Math.abs(profit).toFixed(2)}`
                            : `Profit: +GHS ${profit.toFixed(2)}`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Sparkles className="h-3 w-3 shrink-0" />
                Leave a package blank to keep using its regular selling price even when Promo Pricing is ON.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
