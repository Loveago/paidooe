"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShoppingBag, Wallet, CreditCard, RefreshCw, Disc, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";

const SIZES = [1, 2, 3, 4, 5, 10] as const;

interface SizeConfig {
  priceGhs: number;
  enabled: boolean;
}

interface StockRow {
  id: string;
  gbAmount: number;
  totalPurchased: number;
  remaining: number;
  reserved: number;
  claimed: number;
}

interface PoolResponse {
  pricing: {
    unitPrices: Record<number, SizeConfig>;
    winChancePercent: number;
  };
  stock: StockRow[];
  balances: {
    mainWalletGhs: number;
    storefrontWalletGhs: number;
  };
}

export function StorefrontSpinPoolCard() {
  const { toast } = useToast();
  const [data, setData] = useState<PoolResponse | null>(null);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [paymentMethod, setPaymentMethod] = useState<
    "STOREFRONT_WALLET" | "MAIN_WALLET" | "PAYSTACK"
  >("STOREFRONT_WALLET");
  const [buying, setBuying] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/storefront/spin-pool", { cache: "no-store" });
      if (!res.ok) return;
      const json: PoolResponse = await res.json();
      setData(json);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search).get("spinPool");
    if (sp === "paid") {
      toast("Prize pool payment confirmed! Your Spin & Win stock has been credited.", "success");
    } else if (sp === "failed") {
      toast("Prize pool payment was not completed.", "error");
    }
  }, [toast]);

  const unitPrices = data?.pricing?.unitPrices ?? {};
  const stockBySize = new Map((data?.stock ?? []).map((s) => [s.gbAmount, s]));

  const lineItems = SIZES.map((gb) => {
    const qty = Math.max(0, Math.floor(Number(quantities[gb]) || 0));
    const cfg = unitPrices[gb];
    const priceGhs = cfg?.priceGhs ?? 0;
    const enabled = cfg?.enabled !== false && priceGhs > 0;
    return { gb, qty, priceGhs, enabled, lineTotal: qty * priceGhs };
  }).filter((i) => i.enabled && i.qty > 0);

  const grandTotal = Math.round(lineItems.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
  const totalPrizes = lineItems.reduce((s, i) => s + i.qty, 0);

  const handleBuy = async () => {
    if (lineItems.length === 0) {
      toast("Enter a quantity for at least one data size.", "error");
      return;
    }
    const ok = window.confirm(
      `Buy ${totalPrizes} Spin & Win prize(s) for GHS ${grandTotal.toFixed(2)} via ${
        paymentMethod === "STOREFRONT_WALLET"
          ? "Storefront Wallet"
          : paymentMethod === "MAIN_WALLET"
            ? "Main Wallet"
            : "Paystack"
      }? Prize pool purchases are non-refundable.`
    );
    if (!ok) return;

    setBuying(true);
    try {
      const res = await fetch("/api/storefront/spin-pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          items: lineItems.map((i) => ({ gbAmount: i.gb, quantity: i.qty })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not complete prize pool purchase.", "error");
        return;
      }
      if (json.paymentMethod === "PAYSTACK" && json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }
      toast(json.message || "Prize pool purchased!", "success");
      setQuantities({});
      void load();
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
            <Disc className="h-4 w-4 text-indigo-500" />
            Buy Spin &amp; Win Prizes (Prepaid Pool)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Only sizes you buy appear on your store&apos;s Spin &amp; Win wheel. Customers redeem won codes on your store&apos;s <strong>Free Claim</strong> tab.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" />
          Refresh
        </button>
      </div>

      {/* Non-refundable notice */}
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-300">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          Prize pool purchases are <strong>non-refundable</strong>. Current win rate:{" "}
          <strong>{data?.pricing?.winChancePercent ?? 35}% Win</strong> /{" "}
          <strong>{100 - (data?.pricing?.winChancePercent ?? 35)}% No Win</strong> (1 GB is weighted highest when stocked).
        </span>
      </div>

      {/* Size cards with stock + quantity input */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {SIZES.map((gb) => {
          const cfg = unitPrices[gb];
          if (!cfg || !cfg.enabled || cfg.priceGhs <= 0) return null;
          const st = stockBySize.get(gb);
          const qty = Math.max(0, Math.floor(Number(quantities[gb]) || 0));
          return (
            <div
              key={gb}
              className={cn(
                "rounded-2xl border p-3.5 space-y-2 transition",
                qty > 0
                  ? "border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30"
                  : "border-slate-200 dark:border-slate-700"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900 dark:text-white">{gb} GB</span>
                <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  ₵{cfg.priceGhs.toFixed(2)}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {st?.remaining ?? 0}
                </strong>{" "}
                on wheel · {st?.reserved ?? 0} unclaimed · {st?.claimed ?? 0} claimed
              </p>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="Qty (e.g. 10)"
                value={quantities[gb] ?? ""}
                onChange={(e) =>
                  setQuantities((prev) => ({
                    ...prev,
                    [gb]: e.target.value.replace(/\D/g, ""),
                  }))
                }
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
              />
              {qty > 0 && (
                <p className="text-right font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  = GHS {(qty * cfg.priceGhs).toFixed(2)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Payment Method */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {(
          [
            {
              id: "STOREFRONT_WALLET",
              label: "Storefront Wallet",
              sub: `GHS ${(data?.balances?.storefrontWalletGhs ?? 0).toFixed(2)}`,
              icon: Wallet,
            },
            {
              id: "MAIN_WALLET",
              label: "Main Wallet",
              sub: `GHS ${(data?.balances?.mainWalletGhs ?? 0).toFixed(2)}`,
              icon: Wallet,
            },
            {
              id: "PAYSTACK",
              label: "Paystack",
              sub: "MoMo / Card",
              icon: CreditCard,
            },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          const active = paymentMethod === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setPaymentMethod(m.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer",
                active
                  ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30"
                  : "border-slate-200 dark:border-slate-700"
              )}
            >
              <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white">{m.label}</p>
                <p className="font-mono text-[10px] text-slate-500">{m.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Checkout button */}
      <button
        type="button"
        disabled={buying || totalPrizes === 0}
        onClick={() => void handleBuy()}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-xs sm:text-sm font-black text-white shadow-sm disabled:opacity-50 cursor-pointer"
      >
        <ShoppingBag className="h-4 w-4" />
        {buying
          ? "Processing..."
          : totalPrizes > 0
            ? `Buy ${totalPrizes} Prize${totalPrizes === 1 ? "" : "s"} · GHS ${grandTotal.toFixed(2)}`
            : "Enter Quantities Above to Buy Prizes"}
      </button>
    </div>
  );
}
