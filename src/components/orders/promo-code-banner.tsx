"use client";

import React, { useEffect, useState } from "react";
import { Gift, X, Play, CheckCircle2 } from "lucide-react";

interface BannerPayload {
  visible: boolean;
  ordersCount: number;
  remaining: number;
  qualified: boolean;
  progressPct: number;
  config: {
    title: string;
    requiredOrders: number;
    windowStartHour: number;
    windowEndHour: number;
    windowStartText?: string;
    windowEndText?: string;
    channelUrl: string;
    howItWorks: string;
    resetVersion?: number;
  };
}

function formatHour(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  if (hr === 0) return "12:00 AM";
  if (hr === 12) return "12:00 PM";
  return hr < 12 ? `${hr}:00 AM` : `${hr - 12}:00 PM`;
}

export function PromoCodeBanner() {
  const [data, setData] = useState<BannerPayload | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/free-data/promo-banner", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.visible) return;
        const version = String(json.config?.resetVersion ?? 1);
        try {
          if (localStorage.getItem("promo_drop_banner_dismissed_version") === version) {
            setDismissed(true);
            return;
          }
        } catch {}
        setData(json);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (dismissed || !data?.visible) return null;

  const { config, ordersCount, remaining, qualified, progressPct } = data;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(
        "promo_drop_banner_dismissed_version",
        String(config.resetVersion ?? 1)
      );
    } catch {}
  };

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-[#0B1633] text-white border border-indigo-500/25 shadow-lg px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400 mt-0.5 sm:mt-0">
            <Gift className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm sm:text-base font-black tracking-tight leading-snug">
              {config.title}
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              {qualified ? (
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  You qualified with {ordersCount} orders! Watch the channel for the promo code drop.
                </span>
              ) : (
                <>
                  Get <strong>{config.requiredOrders}</strong> orders between{" "}
                  <strong>{config.windowStartText?.trim() || formatHour(config.windowStartHour)}</strong> and{" "}
                  <strong>{config.windowEndText?.trim() || formatHour(config.windowEndHour)}</strong> to qualify. You have{" "}
                  <strong>{ordersCount}</strong>, <strong>{remaining}</strong> to go.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowInfo(true)}
              className="inline-flex items-center gap-1 text-xs font-bold underline underline-offset-2 text-white hover:text-amber-300 cursor-pointer pt-0.5"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>How it works</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {config.channelUrl && (
              <a
                href={config.channelUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center justify-center rounded-xl bg-white hover:bg-slate-100 px-3.5 text-xs font-bold text-[#0B1633] transition whitespace-nowrap"
              >
                Join channel
              </a>
            )}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss promo banner"
              className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Progress Track */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              qualified ? "bg-emerald-400" : "bg-amber-400"
            }`}
            style={{ width: `${Math.max(progressPct, ordersCount > 0 ? 6 : 0)}%` }}
          />
        </div>
      </div>

      {/* How it works Modal */}
      {showInfo && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setShowInfo(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                How Promo Code Drops Work
              </h3>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {config.howItWorks}
            </p>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="h-10 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
