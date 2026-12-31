"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sliders, CheckCircle2, AlertCircle, RefreshCw, Calculator, Percent, Eye, EyeOff, Save, CheckSquare, Square } from "lucide-react";
import { useToast } from "@/components/toast";

interface Pkg {
  id: string;
  network: string;
  gbAmount: number;
  name: string;
  cost: number; // GHS
}
interface Prod {
  packageId: string;
  sellingPrice: number; // GHS
  isActive: boolean;
}

const NETWORK_STYLES: Record<string, string> = {
  MTN: "border border-amber-500/30 bg-amber-500/10 text-amber-300",
  TELECEL: "border border-rose-500/30 bg-rose-500/10 text-rose-300",
  AIRTELTIGO: "border border-sky-500/30 bg-sky-500/10 text-sky-300",
};

export function PricingEditor({
  packages,
  products,
  minMarkup = 0,
  maxMarkup = null,
  disabled,
}: {
  packages: Pkg[];
  products: Prod[];
  minMarkup?: number;
  maxMarkup?: number | null;
  disabled: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [packageList, setPackageList] = React.useState<Pkg[]>(packages);
  const [productList, setProductList] = React.useState<Prod[]>(products);
  const byId = React.useMemo(() => new Map(productList.map((p) => [p.packageId, p])), [productList]);

  const [prices, setPrices] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(packages.map((p) => [p.id, byId.get(p.id)?.sellingPrice?.toFixed(2) ?? p.cost.toFixed(2)]))
  );

  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [bulkMarkup, setBulkMarkup] = React.useState("");
  const [filter, setFilter] = React.useState<string>("MTN");
  const [sizeFilter, setSizeFilter] = React.useState<"ALL" | "MICRO" | "STANDARD" | "LARGE">("ALL");
  const [estimatorOpen, setEstimatorOpen] = React.useState(false);
  const [estimatorPercent, setEstimatorPercent] = React.useState<number>(20);
  const [msg, setMsgState] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const setMsg = React.useCallback(
    (next: { kind: "ok" | "err"; text: string } | null) => {
      setMsgState(next);
      if (next) toast(next.text, next.kind === "ok" ? "success" : "error");
    },
    [toast]
  );
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);

  // Sync state if props change
  React.useEffect(() => {
    setPackageList(packages);
  }, [packages]);

  React.useEffect(() => {
    setProductList(products);
    const map = new Map(products.map((p) => [p.packageId, p]));
    setPrices((prev) => {
      const next: Record<string, string> = { ...prev };
      for (const pkg of packages) {
        if (next[pkg.id] !== undefined) continue;
        const prod = map.get(pkg.id);
        next[pkg.id] = prod ? prod.sellingPrice.toFixed(2) : pkg.cost.toFixed(2);
      }
      return next;
    });
  }, [products, packages]);

  // Non-blocking auto-sync on mount (runs once, never in a loop)
  const refreshData = React.useCallback(async (overwritePrices = false) => {
    try {
      const res = await fetch("/api/storefront/products");
      if (!res.ok) return;
      const data = await res.json();
      const pkgs: Pkg[] = Array.isArray(data.packages) ? data.packages : [];
      if (pkgs.length > 0) {
        setPackageList(pkgs);
      }
      if (Array.isArray(data.products)) {
        const prods: Prod[] = data.products.map((p: any) => ({
          packageId: p.packageId,
          sellingPrice: p.sellingPrice / 100,
          isActive: p.isActive,
        }));
        setProductList(prods);
        const pMap = new Map(prods.map((p) => [p.packageId, p]));
        setPrices((prev) => {
          const next: Record<string, string> = { ...prev };
          for (const pkg of pkgs) {
            if (!overwritePrices && next[pkg.id] !== undefined) continue;
            const match = pMap.get(pkg.id);
            next[pkg.id] = match ? match.sellingPrice.toFixed(2) : pkg.cost.toFixed(2);
          }
          return next;
        });
      }
    } catch {
      // non-blocking
    }
  }, []);

  React.useEffect(() => {
    refreshData(false);
  }, [refreshData]);

  const networkFiltered = React.useMemo(() => {
    return packageList.filter((p) => filter === "ALL" || p.network === filter);
  }, [packageList, filter]);

  const sizeCounts = React.useMemo(() => {
    let micro = 0;
    let standard = 0;
    let large = 0;
    for (const p of networkFiltered) {
      if (p.gbAmount <= 2) micro += 1;
      else if (p.gbAmount <= 10) standard += 1;
      else large += 1;
    }
    return { all: networkFiltered.length, micro, standard, large };
  }, [networkFiltered]);

  const visible = React.useMemo(() => {
    return [...networkFiltered]
      .filter((p) => {
        if (sizeFilter === "MICRO") return p.gbAmount <= 2;
        if (sizeFilter === "STANDARD") return p.gbAmount >= 3 && p.gbAmount <= 10;
        if (sizeFilter === "LARGE") return p.gbAmount > 10;
        return true;
      })
      .sort((a, b) => {
        if (filter === "ALL" && a.network !== b.network) {
          return a.network.localeCompare(b.network);
        }
        return a.gbAmount - b.gbAmount;
      });
  }, [networkFiltered, filter, sizeFilter]);

  function applyEstimateToVisibleInputs() {
    if (visible.length === 0) return;
    setPrices((prev) => {
      const next = { ...prev };
      for (const p of visible) {
        const simulated = p.cost * (1 + estimatorPercent / 100);
        next[p.id] = simulated.toFixed(2);
      }
      return next;
    });
    setMsg({
      kind: "ok",
      text: `Filled +${estimatorPercent}% estimated price into ${visible.length} visible bundle input${visible.length === 1 ? "" : "s"}. Click Save on a card to publish.`,
    });
  }

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function syncPricesWithProfile() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/products/sync", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to sync storefront prices");
      setMsg({ kind: "ok", text: data.message || "Storefront package prices synced with your pricing profile!" });
      await refreshData(true);
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed to sync storefront prices" });
    } finally {
      setSyncing(false);
    }
  }

  async function savePrice(packageId: string) {
    const val = parseFloat(prices[packageId] || "0");
    if (isNaN(val) || val <= 0) {
      setMsg({ kind: "err", text: "Please enter a valid retail price" });
      return;
    }
    setSavingId(packageId);
    setMsg(null);
    try {
      const currentProd = byId.get(packageId);
      const res = await fetch("/api/storefront/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          sellingPrice: val,
          isActive: currentProd?.isActive ?? true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save retail price");
      setMsg({ kind: "ok", text: "Product retail price calibrated and live." });
      setProductList((prev) => {
        const next = prev.filter((p) => p.packageId !== packageId);
        next.push({
          packageId,
          sellingPrice: data.product.sellingPrice / 100,
          isActive: data.product.isActive,
        });
        return next;
      });
      setPrices((prev) => ({ ...prev, [packageId]: (data.product.sellingPrice / 100).toFixed(2) }));
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed to save retail price" });
    } finally {
      setSavingId(null);
    }
  }

  async function toggleActive(packageId: string, isActive: boolean) {
    const currentPrice = parseFloat(prices[packageId] || "0") || (byId.get(packageId)?.sellingPrice ?? 0);
    setTogglingId(packageId);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          sellingPrice: currentPrice,
          isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to update package state");
      setProductList((prev) => {
        const next = prev.filter((p) => p.packageId !== packageId);
        next.push({
          packageId,
          sellingPrice: data.product.sellingPrice / 100,
          isActive: data.product.isActive,
        });
        return next;
      });
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed to update package state" });
    } finally {
      setTogglingId(null);
    }
  }

  const allVisibleSelected =
    visible.length > 0 && visible.every((p) => selected.has(p.id));

  const toggleSelectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const p of visible) next.delete(p.id);
      } else {
        for (const p of visible) next.add(p.id);
      }
      return next;
    });
  };

  async function saveSelectedBulk() {
    if (selected.size === 0) return;
    setBulkBusy(true);
    setMsg(null);
    let savedCount = 0;
    let failedCount = 0;
    let firstError = "";
    const ids = [...selected];
    const updatedMap = new Map<string, Prod>();
    const updatedPrices: Record<string, string> = {};

    try {
      for (const packageId of ids) {
        const val = parseFloat(prices[packageId] || "0");
        if (isNaN(val) || val <= 0) {
          failedCount += 1;
          if (!firstError) firstError = "One or more selected packages have an invalid price.";
          continue;
        }
        try {
          const currentProd = byId.get(packageId);
          const res = await fetch("/api/storefront/products", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              packageId,
              sellingPrice: val,
              isActive: currentProd?.isActive ?? true,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            failedCount += 1;
            if (!firstError) firstError = data.error ?? "Failed to save retail price.";
            continue;
          }
          savedCount += 1;
          const savedPrice = data.product.sellingPrice / 100;
          updatedMap.set(packageId, {
            packageId,
            sellingPrice: savedPrice,
            isActive: data.product.isActive,
          });
          updatedPrices[packageId] = savedPrice.toFixed(2);
        } catch (e) {
          failedCount += 1;
          if (!firstError) firstError = e instanceof Error ? e.message : "Network error.";
        }
      }

      if (updatedMap.size > 0) {
        setProductList((prev) => {
          const kept = prev.filter((p) => !updatedMap.has(p.packageId));
          return [...kept, ...Array.from(updatedMap.values())];
        });
        setPrices((prev) => ({ ...prev, ...updatedPrices }));
      }

      if (failedCount === 0) {
        setMsg({
          kind: "ok",
          text: `Saved ${savedCount} selected package price${savedCount === 1 ? "" : "s"}!`,
        });
        setSelected(new Set());
      } else {
        setMsg({
          kind: savedCount > 0 ? "ok" : "err",
          text: `Saved ${savedCount}, failed ${failedCount}. ${firstError}`,
        });
      }
      router.refresh();
    } finally {
      setBulkBusy(false);
    }
  }

  async function applyBulkVisibility(isActive: boolean) {
    if (selected.size === 0) return;
    setBulkBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageIds: [...selected], isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Bulk update failed");
      setMsg({
        kind: "ok",
        text: isActive
          ? `Shown ${data.updated} package(s) on your storefront.`
          : `Hidden ${data.updated} package(s) from your storefront.`,
      });
      setSelected(new Set());
      await refreshData(false);
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Bulk update failed" });
    } finally {
      setBulkBusy(false);
    }
  }

  async function applyBulk() {
    setBulkBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageIds: [...selected], markupPercent: parseFloat(bulkMarkup || "0") }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Bulk calibration failed");
      setMsg({ kind: "ok", text: `Updated ${data.updated} product packages across storefront` });
      setSelected(new Set());
      await refreshData(true);
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Bulk calibration failed" });
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border p-4 text-xs font-bold ${
            msg.kind === "ok"
              ? "border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/10 dark:bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E]"
              : "border-red-500/30 bg-red-500/10 text-red-400"
          }`}
        >
          {msg.kind === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <span>{msg.text}</span>
        </div>
      )}
      {disabled && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs font-bold text-amber-300">
          <AlertCircle className="h-4 w-4" />
          <span>Your reseller storefront is inactive — pricing matrix is operating in read-only mode.</span>
        </div>
      )}

      {/* Bulk Markup Command Deck */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-indigo-600/25 dark:border-indigo-500/30 bg-indigo-600/10 dark:bg-indigo-500/15 p-2.5 text-indigo-600 dark:text-indigo-400">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">Batch Margin Calibration</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Apply a uniform profit markup on top of your wholesale cost for all checked packages.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={syncPricesWithProfile}
              disabled={syncing || disabled}
              type="button"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-black text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-40 transition cursor-pointer"
              title="Sync all storefront package prices directly from your active pricing profile"
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Sync Current Prices</span>
            </button>
            <div className="relative flex-1 sm:flex-none">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">GHS</span>
              <input
                value={bulkMarkup}
                onChange={(e) => setBulkMarkup(e.target.value)}
                placeholder="2.00"
                inputMode="decimal"
                className="h-10 w-full sm:w-28 rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] pl-11 pr-3 text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:border-indigo-600 dark:focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              onClick={applyBulk}
              disabled={bulkBusy || selected.size === 0 || disabled}
              className="inline-flex h-10 flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:opacity-40 transition cursor-pointer"
            >
              {bulkBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Apply to ({selected.size}) Selected</span>
            </button>
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              disabled={visible.length === 0 || disabled}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-40 transition cursor-pointer"
              title="Select or deselect all visible packages"
            >
              {allVisibleSelected ? (
                <CheckSquare className="h-3.5 w-3.5" />
              ) : (
                <Square className="h-3.5 w-3.5" />
              )}
              <span>{allVisibleSelected ? "Clear All" : `Select All (${visible.length})`}</span>
            </button>
            <button
              type="button"
              onClick={saveSelectedBulk}
              disabled={bulkBusy || selected.size === 0 || disabled}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-40 transition cursor-pointer"
              title="Save the current input prices for all selected packages"
            >
              {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Bulk Save ({selected.size})</span>
            </button>
            <button
              type="button"
              onClick={() => applyBulkVisibility(false)}
              disabled={bulkBusy || selected.size === 0 || disabled}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:opacity-40 transition cursor-pointer"
              title="Hide all selected packages from your storefront"
            >
              <EyeOff className="h-3.5 w-3.5" />
              <span>Bulk Hide ({selected.size})</span>
            </button>
            <button
              type="button"
              onClick={() => applyBulkVisibility(true)}
              disabled={bulkBusy || selected.size === 0 || disabled}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-40 transition cursor-pointer"
              title="Show all selected packages on your storefront"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Show ({selected.size})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Network Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none -mx-1 px-1 sm:mx-0 sm:px-0">
        {Array.from(
          new Set([
            "MTN",
            "TELECEL",
            "AIRTELTIGO",
            ...packageList.map((p) => p.network),
          ])
        ).map((n) => {
          const isActive = filter === n;
          return (
            <button
              key={n}
              onClick={() => setFilter(n)}
              className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      {/* Size Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none -mx-1 px-1 sm:mx-0 sm:px-0">
        {(
          [
            { key: "ALL", label: `All Sizes (${sizeCounts.all})` },
            { key: "MICRO", label: "Micro (≤ 2GB)" },
            { key: "STANDARD", label: "Standard (3GB–10GB)" },
            { key: "LARGE", label: "Heavy (> 10GB)" },
          ] as const
        ).map((tab) => {
          const isActive = sizeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSizeFilter(tab.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-slate-200 dark:border-[#252B3B] bg-white dark:bg-[#11141D] text-slate-700 dark:text-slate-300 hover:border-indigo-400/60"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Reseller Profit Estimator Toggle & Simulator */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setEstimatorOpen((prev) => !prev)}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-all cursor-pointer ${
            estimatorOpen
              ? "border-indigo-500/70 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-900 dark:text-indigo-200 shadow-sm"
              : "border-indigo-300/70 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-[#11141D] text-indigo-800 dark:text-indigo-300 hover:border-indigo-400 dark:hover:border-indigo-500/60"
          }`}
        >
          <Calculator className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>Reseller Profit Estimator</span>
          <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            {estimatorOpen ? `Active (+${estimatorPercent}%)` : `(+${estimatorPercent}%)`}
          </span>
        </button>

        {estimatorOpen && (
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/20 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  <Percent className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Simulate Your Storefront Retail Margin</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Adjust the profit slider to preview your expected buyer pricing and retail profit per bundle.
                </p>
              </div>
              <span className="self-start rounded-full bg-indigo-600 px-3 py-1 font-mono text-xs font-bold text-white shrink-0">
                +{estimatorPercent}% Margin
              </span>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={estimatorPercent}
                onChange={(e) => setEstimatorPercent(Number(e.target.value))}
                aria-label="Simulate profit margin percentage"
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[10, 15, 20, 25, 30].map((pct) => {
                  const isActive = estimatorPercent === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setEstimatorPercent(pct)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "border border-slate-200 dark:border-[#252B3B] bg-white dark:bg-[#11141D] text-slate-800 dark:text-slate-200 hover:border-indigo-400"
                      }`}
                    >
                      +{pct}%
                    </button>
                  );
                })}
              </div>

              {!disabled && visible.length > 0 && (
                <button
                  type="button"
                  onClick={applyEstimateToVisibleInputs}
                  className="rounded-xl border border-indigo-600/30 bg-white dark:bg-[#11141D] px-3.5 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-all cursor-pointer"
                >
                  Fill +{estimatorPercent}% into Shown ({visible.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Product Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((p) => {
          const prod = byId.get(p.id);
          const price = parseFloat(prices[p.id] || "0");
          const markup = prod || price > 0 ? (price || prod?.sellingPrice || 0) - p.cost : null;
          const estimatedPrice = estimatorOpen ? p.cost * (1 + estimatorPercent / 100) : null;
          const estimatedProfit = estimatedPrice != null ? estimatedPrice - p.cost : null;
          return (
            <ProductCard
              key={p.id}
              pkg={p}
              prod={prod}
              price={prices[p.id]}
              onPriceChange={(v) => setPrices((s) => ({ ...s, [p.id]: v }))}
              onSave={() => savePrice(p.id)}
              onToggleActive={() => prod && toggleActive(p.id, !prod.isActive)}
              checked={selected.has(p.id)}
              onSelect={() => toggle(p.id)}
              markup={markup}
              estimatorPercent={estimatorOpen ? estimatorPercent : null}
              estimatedPrice={estimatedPrice}
              estimatedProfit={estimatedProfit}
              onApplyEstimate={
                estimatedPrice != null
                  ? () => setPrices((s) => ({ ...s, [p.id]: estimatedPrice.toFixed(2) }))
                  : undefined
              }
              minMarkup={minMarkup}
              maxMarkup={maxMarkup}
              isSaving={savingId === p.id}
              isToggling={togglingId === p.id}
              disabled={disabled}
            />
          );
        })}
      </div>
    </div>
  );
}

function ProductCard({
  pkg,
  prod,
  price,
  onPriceChange,
  onSave,
  onToggleActive,
  checked,
  onSelect,
  markup,
  estimatorPercent,
  estimatedPrice,
  estimatedProfit,
  onApplyEstimate,
  minMarkup,
  maxMarkup,
  isSaving,
  isToggling,
  disabled,
}: {
  pkg: Pkg;
  prod?: Prod;
  price: string;
  onPriceChange: (v: string) => void;
  onSave: () => void;
  onToggleActive: () => void;
  checked: boolean;
  onSelect: () => void;
  markup: number | null;
  estimatorPercent: number | null;
  estimatedPrice: number | null;
  estimatedProfit: number | null;
  onApplyEstimate?: () => void;
  minMarkup: number;
  maxMarkup: number | null;
  isSaving: boolean;
  isToggling: boolean;
  disabled: boolean;
}) {
  const isBusy = disabled || isSaving || isToggling;

  return (
    <div
      className={`rounded-3xl border p-5 transition-all duration-200 shadow-xl ${
        checked
          ? "border-indigo-600 dark:border-indigo-500 bg-white dark:bg-[#11141D] ring-1 ring-indigo-600/25"
          : "border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] hover:border-slate-300 dark:hover:border-slate-700"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${NETWORK_STYLES[pkg.network] ?? "border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"}`}>
          {pkg.network}
        </span>
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={checked}
            onChange={onSelect}
            disabled={isBusy}
            className="rounded border-slate-300 dark:border-[#252B3B] bg-slate-50 dark:bg-[#1A1F2C] text-indigo-600 dark:text-indigo-500 focus:ring-0"
          />
          <span className="text-[11px] uppercase tracking-wider">Select</span>
        </label>
      </div>

      <div className="mt-3 flex items-baseline justify-between">
        <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">{pkg.gbAmount} GB</p>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          Wholesale: <strong className="text-slate-700 dark:text-slate-200">GHS {pkg.cost.toFixed(2)}</strong>
        </span>
      </div>

      {estimatorPercent != null && estimatedPrice != null && estimatedProfit != null && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-2 text-[11px]">
          <div className="min-w-0">
            <span className="font-semibold text-indigo-900 dark:text-indigo-200">
              Preview (+{estimatorPercent}%):{" "}
              <strong className="font-mono">GHS {estimatedPrice.toFixed(2)}</strong>
            </span>
            <span className="ml-2 font-mono font-bold text-emerald-700 dark:text-emerald-400">
              +GHS {estimatedProfit.toFixed(2)}
            </span>
          </div>
          {!disabled && onApplyEstimate && (
            <button
              type="button"
              onClick={onApplyEstimate}
              className="shrink-0 rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              Use
            </button>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400 dark:text-slate-500">GHS</span>
          <input
            value={price}
            onChange={(e) => onPriceChange(e.target.value)}
            placeholder="0.00"
            inputMode="decimal"
            disabled={isBusy}
            className="h-10 w-full rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] pl-12 pr-3 font-mono text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:border-indigo-600 dark:focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          onClick={onSave}
          disabled={isBusy}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:opacity-40 transition shadow-sm"
        >
          {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Save</span>
        </button>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-slate-200 dark:border-[#162740]/60 pt-3 text-xs">
        <span
          className={`font-mono text-xs font-bold ${
            markup != null && markup < 0
              ? "text-red-500 dark:text-red-400"
              : "text-[#15803D] dark:text-[#22C55E]"
          }`}
        >
          {markup != null
            ? markup < 0
              ? `Below cost: -GHS ${Math.abs(markup).toFixed(2)}`
              : `Profit: +GHS ${markup.toFixed(2)}`
            : "Unpublished"}
        </span>
        {prod && (
          <button
            onClick={onToggleActive}
            disabled={isBusy}
            title={prod.isActive ? "Hide this package from your storefront" : "Show this package on your storefront"}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
              prod.isActive
                ? "border border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/10 dark:bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300"
                : "border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-emerald-50 hover:text-emerald-700"
            }`}
          >
            {isToggling && <Loader2 className="h-3 w-3 animate-spin" />}
            <span>{prod.isActive ? "Visible · Hide" : "Hidden · Show"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
