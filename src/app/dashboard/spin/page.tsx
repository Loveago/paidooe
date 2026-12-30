"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Gift,
  Copy,
  Check,
  Clock,
  ArrowRight,
  RefreshCw,
  X,
  Disc,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface Segment {
  label: string;
  outcome: string;
  gb: number;
  color: string;
  text: string;
}

interface WonCode {
  id: string;
  code: string;
  gbAmount: number;
  status: string;
  redeemedPhone: string | null;
  redeemedNet: string | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

interface SpinState {
  enabled: boolean;
  canSpinToday: boolean;
  todayDate: string;
  nextResetAt: string;
  totalSpins: number;
  lastSpin: {
    outcome: string;
    gbWon: number;
    code: string | null;
    createdAt: string;
  } | null;
  segments: Segment[];
  myCodes: WonCode[];
}

const DEFAULT_SEGMENTS: Segment[] = [
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "1 GB", outcome: "WIN_1GB", gb: 1, color: "#059669", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "3 GB", outcome: "WIN_3GB", gb: 3, color: "#0d9488", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "2 GB", outcome: "WIN_2GB", gb: 2, color: "#4f46e5", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "4 GB", outcome: "WIN_4GB", gb: 4, color: "#0284c7", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "5 GB", outcome: "WIN_5GB", gb: 5, color: "#7c3aed", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "10 GB", outcome: "WIN_10GB", gb: 10, color: "#d97706", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "50 GB", outcome: "WIN_50GB", gb: 50, color: "#e11d48", text: "#ffffff" },
];

export default function SpinAndWinPage() {
  const { toast } = useToast();
  const [data, setData] = useState<SpinState | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [modalResult, setModalResult] = useState<{
    outcome: string;
    gbWon: number;
    code: string | null;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/spin", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const json: SpinState = await res.json();
      setData(json);
    } catch {
      toast("Failed to load Spin & Win.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const segments = data?.segments?.length ? data.segments : DEFAULT_SEGMENTS;
  const segAngle = 360 / segments.length;

  const handleSpin = async () => {
    if (!data?.enabled || !data?.canSpinToday || spinning) return;
    setSpinning(true);
    try {
      const res = await fetch("/api/spin", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not spin right now.", "error");
        setSpinning(false);
        void load();
        return;
      }

      const targetIndex = Number(json.segmentIndex ?? 0);
      // Pointer is at the top (0 deg). Center of segment i is (i * segAngle + segAngle / 2).
      // To bring segment center to top, final angle mod 360 = 360 - (i * segAngle + segAngle / 2).
      const centerAngle = targetIndex * segAngle + segAngle / 2;
      const targetMod = (360 - centerAngle) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (targetMod - currentMod + 360) % 360;
      const nextRotation = rotation + 360 * 6 + delta;
      setRotation(nextRotation);

      window.setTimeout(() => {
        setSpinning(false);
        setModalResult({
          outcome: json.outcome,
          gbWon: json.gbWon,
          code: json.code,
        });
        void load();
      }, 4200);
    } catch {
      toast("Network error while spinning.", "error");
      setSpinning(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast("Code copied!", "success");
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast("Could not copy code.", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-7 w-7 text-indigo-600" />
      </div>
    );
  }

  // Build SVG wedge path
  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const wedgePath = (index: number, r = 148) => {
    const start = index * segAngle;
    const end = (index + 1) * segAngle;
    const p1 = polarToCartesian(160, 160, r, start);
    const p2 = polarToCartesian(160, 160, r, end);
    return `M 160 160 L ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y} Z`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-4 sm:p-6">
      {/* Hero header */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-600 p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
            <Disc className="h-3.5 w-3.5" />
            Daily Reward Wheel · MTN Only
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Spin &amp; Win Free Data</h1>
          <p className="text-xs sm:text-sm text-indigo-50/90 max-w-xl">
            Spin once every day for a chance to win <strong>1 GB</strong> up to <strong>50 GB</strong> MTN Free Data codes you can redeem instantly on the <strong>Buy Now</strong> page!
          </p>
        </div>
        <Link
          href="/dashboard/buy-now"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-indigo-700 hover:bg-indigo-50 shrink-0"
        >
          <Gift className="h-4 w-4" />
          Redeem Code
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Wheel card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm flex flex-col items-center gap-6">
        {!data?.enabled && (
          <div className="w-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 dark:border-amber-600/40 dark:bg-amber-950/30 dark:text-amber-200 text-center">
            Spin &amp; Win is currently paused by the administrator. Check back soon!
          </div>
        )}

        {/* Wheel wrapper */}
        <div className="relative flex items-center justify-center">
          {/* Pointer at top */}
          <div className="absolute -top-3 z-20 flex flex-col items-center">
            <div className="h-0 w-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md" />
          </div>

          <div className="rounded-full p-2.5 bg-gradient-to-br from-amber-300 via-yellow-500 to-amber-600 shadow-2xl">
            <svg
              viewBox="0 0 320 320"
              className="h-72 w-72 sm:h-80 sm:w-80 select-none"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? "transform 4.1s cubic-bezier(0.15, 0.85, 0.25, 1)" : "none",
              }}
            >
              {segments.map((seg, i) => {
                const labelAngle = i * segAngle + segAngle / 2;
                const pos = polarToCartesian(160, 160, 102, labelAngle);
                return (
                  <g key={i}>
                    <path
                      d={wedgePath(i)}
                      fill={seg.color}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={pos.x}
                      y={pos.y}
                      fill={seg.text}
                      fontSize="11"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${labelAngle}, ${pos.x}, ${pos.y})`}
                    >
                      {seg.label.replace(" FREE", "")}
                    </text>
                  </g>
                );
              })}
              <circle cx="160" cy="160" r="24" fill="#0f172a" stroke="#ffffff" strokeWidth="3" />
              <text
                x="160"
                y="161"
                fill="#fbbf24"
                fontSize="11"
                fontWeight="900"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                SPIN
              </text>
            </svg>
          </div>
        </div>

        {/* Action button */}
        <div className="flex flex-col items-center gap-2 text-center">
          <button
            type="button"
            disabled={!data?.enabled || !data?.canSpinToday || spinning}
            onClick={handleSpin}
            className="inline-flex h-12 min-w-[210px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 px-7 text-sm font-black text-white shadow-lg disabled:opacity-50 cursor-pointer transition"
          >
            {spinning ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Spinning...
              </>
            ) : data?.canSpinToday ? (
              <>
                <Disc className="h-4 w-4" />
                Spin Now (Free)
              </>
            ) : (
              <>
                <Clock className="h-4 w-4" />
                Already Spun Today
              </>
            )}
          </button>

          {!data?.canSpinToday && data?.enabled && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You used your daily spin for {data.todayDate}. Next spin unlocks at{" "}
              <strong>{new Date(data.nextResetAt).toLocaleString()}</strong>.
            </p>
          )}
        </div>
      </div>

      {/* My Won Codes */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="h-4 w-4 text-emerald-500" />
            My Won Free Data Codes ({data?.myCodes.length ?? 0})
          </h2>
          <Link
            href="/dashboard/buy-now"
            className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Go to Buy Now →
          </Link>
        </div>

        {!data?.myCodes.length ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No codes won yet. Spin daily for a chance to win 1 GB or 2 GB free data!
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.myCodes.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {c.code}
                    </span>
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {c.gbAmount} GB
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        c.status === "ACTIVE"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : c.status === "REDEEMED"
                            ? "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                      )}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {c.status === "REDEEMED" && c.redeemedPhone
                      ? `Redeemed for ${c.redeemedPhone} (${c.redeemedNet || ""})`
                      : c.expiresAt
                        ? `Expires ${new Date(c.expiresAt).toLocaleDateString()}`
                        : "Won via Spin & Win"}
                  </p>
                </div>
                {c.status === "ACTIVE" && (
                  <button
                    type="button"
                    onClick={() => copyCode(c.code)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedCode === c.code ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Win / Result Modal */}
      {modalResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setModalResult(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4"
          >
            <button
              type="button"
              onClick={() => setModalResult(null)}
              className="absolute right-3 top-3 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            {modalResult.gbWon > 0 && modalResult.code ? (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Gift className="h-7 w-7" />
                </div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  You Won {modalResult.gbWon} GB FREE!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Copy your single-use code below and redeem it on the <strong>Buy Now → Free Data</strong> tab.
                </p>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 dark:border-emerald-700 dark:bg-emerald-950/40">
                  <span className="font-mono text-sm font-black text-emerald-800 dark:text-emerald-300">
                    {modalResult.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCode(modalResult.code!)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {copiedCode === modalResult.code ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedCode === modalResult.code ? "Copied" : "Copy"}
                  </button>
                </div>
                <Link
                  href="/dashboard/buy-now"
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white"
                >
                  Redeem on Buy Now
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800">
                  <Clock className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  No Win Today
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Better luck tomorrow! You get 1 free spin every single day.
                </p>
                <button
                  type="button"
                  onClick={() => setModalResult(null)}
                  className="h-10 w-full rounded-xl bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900 cursor-pointer"
                >
                  Got it
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
