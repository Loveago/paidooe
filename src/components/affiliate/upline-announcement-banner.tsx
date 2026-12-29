"use client";

import React, { useEffect, useState } from "react";
import { Megaphone, Info, CheckCircle2, AlertTriangle, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface UplineAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
  fromName?: string;
  updatedAt: string;
}

export function UplineAnnouncementBanner() {
  const [ann, setAnn] = useState<UplineAnnouncement | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/affiliate/announcements?scope=upline", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.announcement?.enabled) {
          setAnn(json.announcement);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (!ann) return null;
  const key = `${ann.updatedAt}:${ann.title}`;
  if (dismissedKey === key) return null;

  const toneStyles = {
    info: "border-blue-200 bg-blue-50/90 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-100",
    success: "border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100",
    warning: "border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100",
    danger: "border-rose-200 bg-rose-50/90 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100",
  };

  const Icon =
    ann.tone === "success"
      ? CheckCircle2
      : ann.tone === "warning"
      ? AlertTriangle
      : ann.tone === "danger"
      ? AlertCircle
      : Megaphone;

  return (
    <div
      className={cn(
        "relative flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xs",
        toneStyles[ann.tone] || toneStyles.info
      )}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5 opacity-90" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs sm:text-sm font-bold leading-snug">
            {ann.title || "Message from your Main Agent"}
          </p>
          {ann.fromName && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/5 dark:bg-white/10 px-2 py-0.5 text-[10px] font-semibold">
              <Info className="h-2.5 w-2.5" />
              {ann.fromName}
            </span>
          )}
        </div>
        {ann.message && (
          <p className="text-xs leading-relaxed opacity-90 whitespace-pre-line">
            {ann.message}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setDismissedKey(key)}
        aria-label="Dismiss announcement"
        className="shrink-0 opacity-60 hover:opacity-100 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
