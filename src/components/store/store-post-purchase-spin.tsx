"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Disc, Gift, Copy, Check, Loader2, ArrowRight } from "lucide-react";
import { useToast } from "@/components/toast";
import { storeHref } from "./brands";

interface WheelSegment {
  label: string;
  gb: number;
  outcome: string;
  color: string;
  text: string;
}

interface CheckState {
  enabled: boolean;
  hasStock?: boolean;
  qualified: boolean;
  alreadySpunToday?: boolean;
  ruleMode?: "MIN_GB" | "EVERY_N_ORDERS" | "PERIOD_COUNT";
  minGbAmount?: number;
  orderGbAmount?: number;
  ordersCount?: number;
  requiredOrders?: number;
  remaining?: number;
  segments?: WheelSegment[];
}

export function StorePostPurchaseSpin({
  slug,
  email,
  orderRef,
}: {
  slug: string;
  email: string | null;
  orderRef?: string | null;
}) {
  const { toast } = useToast();
  const [state, setState] = useState<CheckState | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ outcome: string; gbWon: number; code: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!email) return;
    let active = true;
    fetch(`/api/store/${encodeURIComponent(slug)}/spin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, orderRef, action: "check" }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.enabled) setState(json);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [slug, email, orderRef]);

  if (!email || !state?.enabled) return null;

  const prizeLabels = Array.from(
    new Set((state.segments ?? []).filter((s) => s.gb > 0).map((s) => `${s.gb} GB`))
  );

  const handleSpin = async () => {
    setSpinning(true);
    try {
      const res = await fetch(`/api/store/${encodeURIComponent(slug)}/spin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, orderRef, action: "spin" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not spin right now.", "error");
        return;
      }
      setResult(json);
      setState((prev) => (prev ? { ...prev, qualified: false, alreadySpunToday: true } : prev));
    } finally {
      setSpinning(false);
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-300/80 bg-emerald-50/70 dark:border-emerald-700/60 dark:bg-emerald-950/30 p-4 text-center space-y-2.5">
      <div className="flex items-center justify-center gap-1.5 text-sm font-black text-emerald-800 dark:text-emerald-300">
        <Gift className="h-4 w-4" />
        <span>Store Spin &amp; Win</span>
      </div>

      {prizeLabels.length > 0 && !result && (
        <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/90">
          Available prizes: <strong>{prizeLabels.join(" · ")}</strong>
        </p>
      )}

      {result ? (
        result.gbWon > 0 && result.code ? (
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-slate-800 dark:text-white">
              Congrats! You won {result.gbWon} GB FREE MTN Data!
            </p>
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400 bg-white dark:bg-slate-900 px-3 py-2">
              <span className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-300">
                {result.code}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.code!);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <Link
              href={storeHref(slug, "claim")}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white"
            >
              Redeem on Free Claim Tab
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            No win this time — keep buying to unlock your next spin!
          </p>
        )
      ) : !state.hasStock ? (
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Spin &amp; Win prizes are temporarily out of stock. Check back soon!
        </p>
      ) : state.qualified ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-700 dark:text-slate-200">
            {state.ruleMode === "MIN_GB" ? (
              <>
                Your <strong>{state.orderGbAmount} GB</strong> purchase unlocked a free Spin &amp; Win!
              </>
            ) : (
              <>
                You qualified after <strong>{state.ordersCount}</strong> orders!
              </>
            )}
          </p>
          <button
            type="button"
            disabled={spinning}
            onClick={handleSpin}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {spinning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Disc className="h-4 w-4" />}
            {spinning ? "Spinning..." : "Spin for Free MTN Data"}
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {state.alreadySpunToday
            ? state.ruleMode === "MIN_GB"
              ? "You already used the Spin & Win for this order."
              : "You already used your Spin & Win on this store today."
            : state.ruleMode === "MIN_GB"
              ? `Buy ${state.minGbAmount} GB or more in a single order to unlock a free Spin & Win!`
              : `You have ${state.ordersCount ?? 0} order(s). ${state.remaining ?? 0} more to unlock Spin & Win!`}
        </p>
      )}
    </div>
  );
}
