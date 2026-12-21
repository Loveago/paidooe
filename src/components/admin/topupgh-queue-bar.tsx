"use client";

import * as React from "react";
import { Layers, RefreshCw, Clock, ChevronDown, ChevronUp, Zap } from "lucide-react";

interface QueuedOrderItem {
  id: number;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  createdAt: string;
}

interface QueueState {
  active: boolean;
  count: number;
  dispatchDelayMinutes: number;
  oldestOrderAt: string | null;
  nextDispatchAt: string | null;
  dueNow: boolean;
  orders: QueuedOrderItem[];
}

function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return "—";
  const diff = Math.max(0, Date.parse(targetIso) - nowMs);
  if (diff <= 0) return "Due now";
  const totalSec = Math.ceil(diff / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`;
}

export function TopUpGhQueueBar({ refreshToken }: { refreshToken?: Date | null }) {
  const [queue, setQueue] = React.useState<QueueState | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [flushing, setFlushing] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const flushNow = React.useCallback(async () => {
    setFlushing(true);
    try {
      await fetch("/api/admin/provider-apis/topupgh-queue", { method: "POST" });
    } catch {
      // ignore
    } finally {
      setFlushing(false);
    }
  }, []);

  const loadQueue = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/provider-apis/topupgh-queue", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setQueue(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadQueue();
    const timer = setInterval(() => void loadQueue(), 15000);
    return () => clearInterval(timer);
  }, [loadQueue, refreshToken]);

  React.useEffect(() => {
    if (!queue?.nextDispatchAt || queue.count === 0) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [queue?.nextDispatchAt, queue?.count]);

  if (!queue?.active) return null;

  const ready = queue.dueNow;
  const countdown = formatCountdown(queue.nextDispatchAt, nowMs);
  const delayMins = queue.dispatchDelayMinutes ?? 5;

  let pct = 0;
  if (queue.count > 0 && delayMins > 0 && queue.oldestOrderAt) {
    const elapsed = Math.max(0, nowMs - Date.parse(queue.oldestOrderAt));
    pct = Math.min(100, Math.round((elapsed / (delayMins * 60_000)) * 100));
  } else if (queue.count > 0 && ready) {
    pct = 100;
  }

  return (
    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-[#11141D] p-3.5 sm:p-4 shadow-xs space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                GHConnect (TopUpGH) Timer Queue
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold font-mono ${
                  ready
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                    : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                }`}
              >
                {ready ? <Zap className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                {queue.count} queued
                {queue.count > 0 && !ready ? ` • ${countdown}` : ready ? " • due now" : ""}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {queue.count === 0
                ? `No pending orders in queue (timer: ${delayMins} min, no minimum order count).`
                : ready
                  ? "Timer reached — queued orders are ready to dispatch together to GHConnect."
                  : `Auto-dispatches all ${queue.count} queued order(s) together in ${countdown} (${delayMins} min timer).`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {ready && queue.count > 0 && (
            <button
              type="button"
              onClick={async () => {
                await flushNow();
                await loadQueue();
              }}
              disabled={flushing}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{flushing ? "Sending..." : "Send Now"}</span>
            </button>
          )}
          {queue.orders.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
            >
              <span>{expanded ? "Hide" : "View"} ({queue.count})</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadQueue()}
            disabled={loading}
            aria-label="Refresh GHConnect queue"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] text-[#475569] dark:text-[#94A3B8] hover:text-[#4F46E5] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Timer Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            ready ? "bg-emerald-500" : "bg-gradient-to-r from-[#4F46E5] to-[#6366F1]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Optional Queued Order Preview */}
      {expanded && queue.orders.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] divide-y divide-[#E2E8F0] dark:divide-[#252B3B] max-h-48 overflow-y-auto text-xs">
          {queue.orders.map((o) => (
            <div key={o.id} className="flex items-center justify-between px-3 py-2 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">#{o.id}</span>
                <span className="font-mono text-[#475569] dark:text-[#94A3B8] truncate">{o.phoneNumber}</span>
              </div>
              <span className="shrink-0 font-semibold text-indigo-600 dark:text-indigo-400">
                {o.network} {o.gbAmount}GB
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
