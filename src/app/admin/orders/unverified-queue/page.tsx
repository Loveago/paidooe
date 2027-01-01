"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  CheckCircle2,
  Clock,
  PauseCircle,
  AlertTriangle,
  XCircle,
  BarChart3,
} from "lucide-react";
import { formatGHS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface QueuedOrder {
  id: number;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  amount: number;
  packageName: string | null;
  reason: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    email: string;
  } | null;
}

interface DispatchLog {
  id: string;
  orderId: number | null;
  providerReference: string | null;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  createdAt: string;
  phoneNumber: string | null;
  network: string | null;
  gbAmount: number | null;
  orderStatus: string | null;
}

interface DispatchStats {
  sentToday: number;
  failedToday: number;
  unverifiedFailedToday: number;
  sentTotal: number;
  failedTotal: number;
  unverifiedFailedTotal: number;
  lastBatch: {
    at: string;
    reference: string | null;
    total: number;
    sent: number;
    failed: number;
    unverifiedFailed: number;
  } | null;
}

interface QueueResponse {
  count: number;
  threshold: number;
  readyToFlush: boolean;
  autoQueueEnabled: boolean;
  topupghActive: boolean;
  tskVerificationEnabled: boolean;
  orders: QueuedOrder[];
  stats: DispatchStats;
  recentDispatches: DispatchLog[];
}

export default function UnverifiedQueuePage() {
  const { toast } = useToast();
  const [data, setData] = useState<QueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [dispatchFilter, setDispatchFilter] = useState<"ALL" | "SENT" | "FAILED">("ALL");

  const loadQueue = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch("/api/admin/orders/unverified-queue", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load queue");
      const json: QueueResponse = await res.json();
      setData(json);
      setSelectedIds((prev) => prev.filter((id) => json.orders.some((o) => o.id === id)));
    } catch {
      toast("Failed to load Unverified Queue", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    loadQueue();
    const timer = setInterval(() => {
      loadQueue(false);
    }, 15000);
    return () => clearInterval(timer);
  }, [loadQueue]);

  const handleToggleAutoQueue = async () => {
    if (!data) return;
    const nextEnabled = !data.autoQueueEnabled;
    setToggling(true);
    try {
      const res = await fetch("/api/admin/orders/unverified-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_auto_queue", enabled: nextEnabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update auto-queue setting", "error");
        return;
      }
      setData((prev) => (prev ? { ...prev, autoQueueEnabled: nextEnabled } : prev));
      toast(
        json.message || (nextEnabled ? "Auto-queue turned ON" : "Auto-queue turned OFF"),
        nextEnabled ? "success" : "info"
      );
    } catch {
      toast("Failed to update auto-queue setting", "error");
    } finally {
      setToggling(false);
    }
  };

  const handleFlush = async (force = false) => {
    if (!data || data.count === 0) return;
    if (force && data.count < data.threshold) {
      const ok = window.confirm(
        `Only ${data.count}/${data.threshold} orders are queued. Force-send to TopUpGH now? (TopUpGH normally requires at least 5 orders.)`
      );
      if (!ok) return;
    }
    setFlushing(true);
    try {
      const res = await fetch("/api/admin/orders/unverified-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "flush", force }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Flush failed", "error");
      } else {
        toast(json.message || "Queue flush completed", json.flushed ? "success" : "info");
      }
      await loadQueue(true);
    } catch {
      toast("Failed to trigger queue flush", "error");
    } finally {
      setFlushing(false);
    }
  };

  const handleRemoveSelected = async () => {
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      `Remove ${selectedIds.length} selected order(s) from the fallback queue and hold them on manual PENDING?`
    );
    if (!ok) return;
    setRemoving(true);
    try {
      const res = await fetch("/api/admin/orders/unverified-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", orderIds: selectedIds }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to remove orders", "error");
      } else {
        toast(`Removed ${json.removed ?? selectedIds.length} order(s) from queue`, "success");
        setSelectedIds([]);
      }
      await loadQueue(true);
    } catch {
      toast("Failed to remove selected orders", "error");
    } finally {
      setRemoving(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const orders = data?.orders ?? [];
  const count = data?.count ?? 0;
  const threshold = data?.threshold ?? 5;
  const progressPct = Math.min(100, Math.round((count / threshold) * 100));
  const allSelected = orders.length > 0 && orders.every((o) => selectedIds.includes(o.id));
  const stats = data?.stats;
  const recentDispatches = data?.recentDispatches ?? [];
  const filteredDispatches = recentDispatches.filter((d) => {
    if (dispatchFilter === "SENT") return d.success;
    if (dispatchFilter === "FAILED") return !d.success;
    return true;
  });

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Orders
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Unverified Queue
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                TSK unverified rejections held here and auto-sent to TopUpGH at {threshold} orders
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(data?.autoQueueEnabled)}
            disabled={toggling || !data}
            onClick={handleToggleAutoQueue}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition cursor-pointer disabled:opacity-50",
              data?.autoQueueEnabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-rose-400 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300"
            )}
          >
            <span
              className={cn(
                "relative inline-flex h-4 w-7 items-center rounded-full transition-colors",
                data?.autoQueueEnabled ? "bg-emerald-500" : "bg-rose-500"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3 w-3 transform rounded-full bg-white transition-transform",
                  data?.autoQueueEnabled ? "translate-x-3.5" : "translate-x-0.5"
                )}
              />
            </span>
            <span>{data?.autoQueueEnabled ? "Auto-Queue: ON" : "Auto-Queue: OFF"}</span>
          </button>
          <button
            type="button"
            onClick={() => loadQueue(true)}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => handleFlush(count < threshold)}
            disabled={flushing || count === 0 || !data?.topupghActive}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {flushing
              ? "Sending..."
              : count >= threshold
              ? `Send Batch to TopUpGH (${count})`
              : `Force Send (${count}/${threshold})`}
          </button>
        </div>
      </div>

      {/* Status & Progress Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Progress card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Auto-Flush Threshold
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {count} <span className="text-base font-medium text-slate-400">/ {threshold} orders</span>
              </p>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                count >= threshold
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
              )}
            >
              {count >= threshold ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Ready to Flush
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Waiting ({threshold - count} more)
                </>
              )}
            </span>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                count >= threshold ? "bg-emerald-500" : "bg-amber-500"
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            Duplicate protection is active: queued orders cannot be re-sent to TSK or picked up by the regular timer queue.
          </p>
        </div>

        {/* Provider Status card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Gateway Status
          </p>
          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              TopUpGH Target
            </span>
            {data?.topupghActive ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                <PauseCircle className="h-3 w-3" /> Paused
              </span>
            )}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              TSK Verify Endpoint
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                data?.tskVerificationEnabled
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              )}
            >
              {data?.tskVerificationEnabled ? "ON" : "OFF"}
            </span>
          </div>
          {data && !data.autoQueueEnabled && (
            <p className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              <PauseCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Auto-Queue is turned OFF — unverified TSK rejections are held on manual PENDING so you can export and handle them yourself.
            </p>
          )}
          {!data?.topupghActive && (
            <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              TopUpGH is paused — orders stay safely queued on PENDING until re-enabled.
            </p>
          )}
        </div>
      </div>

      {/* Dispatch Statistics */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Sent Today
              </p>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-900 dark:text-emerald-100 tabular-nums">
              {stats.sentToday}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
              All-time: {stats.sentTotal}
            </p>
          </div>

          <div className="rounded-2xl border border-rose-200/70 bg-rose-50/50 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Failed / Unverified Today
              </p>
              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-rose-900 dark:text-rose-100 tabular-nums">
              {stats.failedToday}
            </p>
            <p className="mt-0.5 text-[11px] text-rose-700/80 dark:text-rose-300/80">
              Unverified: {stats.unverifiedFailedToday} · All-time: {stats.failedTotal}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 col-span-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Last TopUpGH Batch
              </p>
              <BarChart3 className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            </div>
            {stats.lastBatch ? (
              <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {stats.lastBatch.total} total
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {stats.lastBatch.sent} sent
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                      stats.lastBatch.failed > 0
                        ? "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    )}
                  >
                    {stats.lastBatch.failed} failed
                    {stats.lastBatch.unverifiedFailed > 0
                      ? ` (${stats.lastBatch.unverifiedFailed} unverified)`
                      : ""}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {stats.lastBatch.reference ? `${stats.lastBatch.reference} · ` : ""}
                  {new Date(stats.lastBatch.at).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No TopUpGH batches sent yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bulk actions bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 dark:border-rose-500/30 dark:bg-rose-950/30">
          <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
            {selectedIds.length} order(s) selected
          </span>
          <button
            type="button"
            disabled={removing}
            onClick={handleRemoveSelected}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {removing ? "Removing..." : "Remove from Queue"}
          </button>
        </div>
      )}

      {/* Queued Orders Table */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Queued Orders ({orders.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14">
            <Spinner className="h-6 w-6 text-brand-600" />
          </div>
        ) : orders.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-1.5">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500/60" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Fallback queue is empty
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Any order rejected by TSK as unverified will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() =>
                        setSelectedIds(allSelected ? [] : orders.map((o) => o.id))
                      }
                      className="rounded border-slate-300 text-brand-600 cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Bundle</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Customer / Agent</th>
                  <th className="px-4 py-3">Rejection Reason</th>
                  <th className="px-4 py-3 text-right">Queued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(o.id)}
                        onChange={() => toggleSelect(o.id)}
                        className="rounded border-slate-300 text-brand-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                      #{o.id}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {o.phoneNumber}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {o.network} · {o.gbAmount} GB
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatGHS(o.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {o.user?.name || o.user?.username || "—"}
                      </p>
                      <p className="text-[11px] text-slate-400">{o.user?.email || ""}</p>
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-amber-700 dark:text-amber-300" title={o.reason}>
                      {o.reason || "Unverified number on TSK"}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap">
                      {new Date(o.updatedAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent TopUpGH Dispatches */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Recent TopUpGH Dispatches ({filteredDispatches.length})
          </h2>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">
            {(["ALL", "SENT", "FAILED"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDispatchFilter(tab)}
                className={cn(
                  "rounded-lg px-2.5 py-1 transition cursor-pointer",
                  dispatchFilter === tab
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                )}
              >
                {tab === "ALL"
                  ? `All (${recentDispatches.length})`
                  : tab === "SENT"
                  ? `Sent (${recentDispatches.filter((d) => d.success).length})`
                  : `Failed (${recentDispatches.filter((d) => !d.success).length})`}
              </button>
            ))}
          </div>
        </div>

        {filteredDispatches.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No {dispatchFilter === "ALL" ? "" : dispatchFilter.toLowerCase() + " "}dispatch logs found yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Bundle</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Reference / Reason</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {d.orderId ? `#${d.orderId}` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {d.phoneNumber || "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {d.network && d.gbAmount ? `${d.network} · ${d.gbAmount} GB` : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {d.success ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Sent
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                          <XCircle className="h-3 w-3" /> Failed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      {d.success ? (
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {d.providerReference || "Accepted"}
                          {d.orderStatus ? ` · ${d.orderStatus}` : ""}
                        </span>
                      ) : (
                        <span className="text-rose-700 dark:text-rose-300" title={d.errorMessage || ""}>
                          {d.errorMessage || "Rejected by TopUpGH"}
                          {d.orderStatus ? ` (${d.orderStatus})` : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap">
                      {new Date(d.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
