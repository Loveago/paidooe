"use client";

import * as React from "react";
import { X, ExternalLink } from "lucide-react";

type Placement =
  | "AGENT_DASHBOARD"
  | "AGENT_STORE"
  | "SUB_AGENT_DASHBOARD"
  | "SUB_AGENT_STORE";

interface BroadcastAdItem {
  id: string;
  title: string;
  content: string;
  imageUrl?: string | null;
  displayFrequency: "ONCE" | "EVERY_VISIT";
  maxDisplayCount: number;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  resetVersion: number;
}

export function BroadcastPopup({ placement }: { placement: Placement }) {
  const [activeAd, setActiveAd] = React.useState<BroadcastAdItem | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch(`/api/broadcasts/active?placement=${placement}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list: BroadcastAdItem[] = Array.isArray(data?.broadcasts) ? data.broadcasts : [];
        for (const ad of list) {
          const storageKey = `toppify_brd_${ad.id}_v${ad.resetVersion || 1}`;
          const sessionKey = `toppify_brd_sess_${ad.id}_v${ad.resetVersion || 1}`;
          let count = 0;
          let seenThisVisit = false;
          try {
            count = Number(window.localStorage.getItem(storageKey) || "0") || 0;
            seenThisVisit = window.sessionStorage.getItem(sessionKey) === "1";
          } catch {}

          const maxCount = Math.max(1, Number(ad.maxDisplayCount) || 1);
          if (ad.displayFrequency === "ONCE" && count >= 1) continue;
          if (count >= maxCount) continue;
          if (ad.displayFrequency === "EVERY_VISIT" && seenThisVisit) continue;

          try {
            window.localStorage.setItem(storageKey, String(count + 1));
            window.sessionStorage.setItem(sessionKey, "1");
          } catch {}

          fetch("/api/broadcasts/view", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: ad.id }),
          }).catch(() => {});

          setActiveAd(ad);
          break;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [placement]);

  if (!activeAd) return null;

  const ctaUrl = activeAd.buttonUrl
    ? /^https?:\/\//i.test(activeAd.buttonUrl) || activeAd.buttonUrl.startsWith("/")
      ? activeAd.buttonUrl
      : `https://${activeAd.buttonUrl}`
    : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={() => setActiveAd(null)}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#252B3B] dark:bg-[#11141D]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setActiveAd(null)}
          aria-label="Close announcement"
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {activeAd.imageUrl && (
          <div className="max-h-60 w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
            <img
              src={activeAd.imageUrl}
              alt={activeAd.title}
              className="h-full max-h-60 w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 space-y-3">
          <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white pr-6">
            {activeAd.title}
          </h3>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {activeAd.content}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-3">
            {activeAd.buttonLabel && ctaUrl && (
              <a
                href={ctaUrl}
                target={ctaUrl.startsWith("/") ? "_self" : "_blank"}
                rel="noopener noreferrer"
                onClick={() => setActiveAd(null)}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <span>{activeAd.buttonLabel}</span>
                {!ctaUrl.startsWith("/") && <ExternalLink className="h-4 w-4" />}
              </a>
            )}
            <button
              type="button"
              onClick={() => setActiveAd(null)}
              className={`h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer ${
                activeAd.buttonLabel && ctaUrl ? "" : "w-full"
              }`}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
