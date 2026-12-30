"use client";

import React, { useEffect, useState } from "react";
import { Flame } from "lucide-react";

interface PromoCountdownProps {
  title: string;
  subtitle?: string | null;
  endsAt: string;
}

function getTimeLeft(endsAtIso: string) {
  const diff = new Date(endsAtIso).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  return { days, hrs, min, sec };
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function PromoCountdownBanner({ title, subtitle, endsAt }: PromoCountdownProps) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hrs: number;
    min: number;
    sec: number;
  } | null>(null);

  useEffect(() => {
    const update = () => setTimeLeft(getTimeLeft(endsAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  if (!timeLeft) return null;

  const formattedEnd = (() => {
    try {
      return new Date(endsAt).toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
      });
    } catch {
      return "";
    }
  })();

  return (
    <div className="rounded-2xl border-2 border-rose-500/80 bg-[#0d1526] p-4 sm:p-5 text-white shadow-lg space-y-3">
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-sm sm:text-base font-black text-rose-500 tracking-tight">
          <Flame className="h-4 w-4 fill-amber-400 text-rose-500 shrink-0" />
          <span>{title || "Limited Time Promo!"}</span>
        </p>
        <p className="text-xs text-slate-300 leading-relaxed">
          {subtitle?.trim()
            ? subtitle
            : formattedEnd
              ? `Promo prices run until ${formattedEnd}. Prices may go back to normal after.`
              : "Promo prices are live for a limited time only."}
        </p>
      </div>

      <div className="flex items-center justify-center gap-2 sm:gap-3 pt-0.5">
        {[
          { label: "DAYS", val: pad2(timeLeft.days) },
          { label: "HRS", val: pad2(timeLeft.hrs) },
          { label: "MIN", val: pad2(timeLeft.min) },
          { label: "SEC", val: pad2(timeLeft.sec) },
        ].map((unit) => (
          <div
            key={unit.label}
            className="flex min-w-[58px] sm:min-w-[68px] flex-col items-center justify-center rounded-xl border border-white/10 bg-[#050811] px-2.5 py-2"
          >
            <span className="font-mono text-lg sm:text-xl font-black text-amber-400 tabular-nums leading-none">
              {unit.val}
            </span>
            <span className="mt-1 text-[9px] font-bold tracking-widest text-slate-400">
              {unit.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UplinePromoCountdownBanner() {
  const [data, setData] = useState<{
    enabled: boolean;
    title: string;
    subtitle: string;
    endsAt: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/affiliate/promo-countdown?scope=upline", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.countdown?.enabled && json.countdown.endsAt) {
          setData(json.countdown);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (!data?.enabled || !data.endsAt) return null;

  return (
    <PromoCountdownBanner
      title={data.title}
      subtitle={data.subtitle}
      endsAt={data.endsAt}
    />
  );
}
