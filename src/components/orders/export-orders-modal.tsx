"use client";

import * as React from "react";
import { Calendar, Clock, Download, FileSpreadsheet, Loader2, RotateCcw, X } from "lucide-react";
import { useToast } from "@/components/toast";

type DatePreset =
  | "TODAY"
  | "YESTERDAY"
  | "LAST_24H"
  | "LAST_7D"
  | "LAST_30D"
  | "THIS_MONTH"
  | "ALL_TIME"
  | "CUSTOM";

const DATE_PRESETS: Array<{ key: DatePreset; label: string }> = [
  { key: "TODAY", label: "Today" },
  { key: "YESTERDAY", label: "Yesterday" },
  { key: "LAST_24H", label: "Last 24 Hours" },
  { key: "LAST_7D", label: "Last 7 Days" },
  { key: "LAST_30D", label: "Last 30 Days" },
  { key: "THIS_MONTH", label: "This Month" },
  { key: "ALL_TIME", label: "All Time" },
  { key: "CUSTOM", label: "Custom Date & Time" },
];

const QUICK_TIMES = [
  { label: "Full Day (00:00 - 23:59)", start: "00:00", end: "23:59" },
  { label: "Morning (06:00 - 12:00)", start: "06:00", end: "12:00" },
  { label: "Afternoon (12:00 - 18:00)", start: "12:00", end: "18:00" },
  { label: "Evening (18:00 - 23:59)", start: "18:00", end: "23:59" },
  { label: "End at Now", start: null, end: "NOW" },
];

const NETWORK_OPTIONS = [
  { key: "ALL", label: "All Networks", dot: null },
  { key: "MTN", label: "MTN", dot: "bg-amber-400" },
  { key: "TELECEL", label: "Telecel", dot: "bg-rose-500" },
  { key: "AIRTELTIGO", label: "AT iShare", dot: "bg-blue-500" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time", dot: "bg-indigo-500" },
];

const STATUS_OPTIONS = [
  { key: "ALL", label: "All Statuses", dot: null },
  { key: "SUCCESS", label: "Delivered / Success", dot: "bg-emerald-500" },
  { key: "PROCESSING", label: "Processing", dot: "bg-blue-500" },
  { key: "PENDING", label: "Pending", dot: "bg-amber-500" },
  { key: "REFUNDED", label: "Refunded", dot: "bg-violet-500" },
  { key: "FAILED", label: "Failed", dot: "bg-rose-500" },
];

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nowTimeStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function computeRange(
  preset: DatePreset,
  fromDate: string,
  fromTime: string,
  toDate: string,
  toTime: string
): { from: string | null; to: string | null; label: string } {
  const now = new Date();
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (preset === "TODAY") {
    return { from: startOfDay(now).toISOString(), to: endOfDay(now).toISOString(), label: "Today" };
  }
  if (preset === "YESTERDAY") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { from: startOfDay(y).toISOString(), to: endOfDay(y).toISOString(), label: "Yesterday" };
  }
  if (preset === "LAST_24H") {
    const f = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return { from: f.toISOString(), to: now.toISOString(), label: "Last 24 Hours" };
  }
  if (preset === "LAST_7D") {
    const f = new Date(now);
    f.setDate(f.getDate() - 6);
    return { from: startOfDay(f).toISOString(), to: endOfDay(now).toISOString(), label: "Last 7 Days" };
  }
  if (preset === "LAST_30D") {
    const f = new Date(now);
    f.setDate(f.getDate() - 29);
    return { from: startOfDay(f).toISOString(), to: endOfDay(now).toISOString(), label: "Last 30 Days" };
  }
  if (preset === "THIS_MONTH") {
    const f = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { from: f.toISOString(), to: endOfDay(now).toISOString(), label: "This Month" };
  }
  if (preset === "CUSTOM") {
    const fromIso = fromDate ? new Date(`${fromDate}T${fromTime || "00:00"}:00`).toISOString() : null;
    const toIso = toDate ? new Date(`${toDate}T${toTime || "23:59"}:59`).toISOString() : null;
    return {
      from: fromIso,
      to: toIso,
      label: `${fromDate} ${fromTime || "00:00"} → ${toDate} ${toTime || "23:59"}`,
    };
  }
  return { from: null, to: null, label: "All Time" };
}

export function ExportOrdersModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [datePreset, setDatePreset] = React.useState<DatePreset>("ALL_TIME");
  const [fromDate, setFromDate] = React.useState(todayStr());
  const [fromTime, setFromTime] = React.useState("00:00");
  const [toDate, setToDate] = React.useState(todayStr());
  const [toTime, setToTime] = React.useState("23:59");
  const [network, setNetwork] = React.useState("ALL");
  const [status, setStatus] = React.useState("ALL");
  const [downloading, setDownloading] = React.useState(false);

  if (!open) return null;

  function resetFilters() {
    setDatePreset("ALL_TIME");
    const t = todayStr();
    setFromDate(t);
    setFromTime("00:00");
    setToDate(t);
    setToTime("23:59");
    setNetwork("ALL");
    setStatus("ALL");
  }

  async function handleDownload() {
    setDownloading(true);
    try {
      const range = computeRange(datePreset, fromDate, fromTime, toDate, toTime);
      const params = new URLSearchParams();
      if (range.from) params.set("from", range.from);
      if (range.to) params.set("to", range.to);
      params.set("dateLabel", range.label);
      if (network !== "ALL") params.set("network", network);
      if (status !== "ALL") params.set("status", status);

      const res = await fetch(`/api/orders/export?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast(err?.error || "Failed to export orders", "error");
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      a.download = match?.[1] || `Toppify-Orders-${todayStr()}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast("Orders exported to Excel successfully!", "success");
      onClose();
    } catch {
      toast("Network error while exporting orders", "error");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-[#162740] px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Export Orders to Excel
                </h2>
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  Filter &amp; Customize
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Filter orders by exact date, time, network, and status. Exports a Summary Overview and detailed Sent Orders sheet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-6 py-5 max-h-[75vh] overflow-y-auto">
          {/* Date & Time Filter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                Date &amp; Time Filter
              </span>
              <span className="text-[11px] text-slate-400">Time accurate to the minute</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {DATE_PRESETS.map((p) => {
                const active = datePreset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setDatePreset(p.key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#070d18] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#101c30]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {datePreset === "CUSTOM" && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1e2e4a] bg-slate-50/70 dark:bg-[#070d18]/60 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-300">From (Start)</span>
                      <span className="text-slate-400">Date &amp; Time</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="time"
                        value={fromTime}
                        onChange={(e) => setFromTime(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-300">To (End)</span>
                      <span className="text-slate-400">Date &amp; Time</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="time"
                        value={toTime}
                        onChange={(e) => setToTime(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-1">
                    <Clock className="h-3 w-3" /> Quick Time:
                  </span>
                  {QUICK_TIMES.map((qt) => (
                    <button
                      key={qt.label}
                      type="button"
                      onClick={() => {
                        if (qt.start) setFromTime(qt.start);
                        if (qt.end === "NOW") {
                          setToDate(todayStr());
                          setToTime(nowTimeStr());
                        } else {
                          setToTime(qt.end);
                        }
                      }}
                      className="rounded-md border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                    >
                      {qt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Network Provider */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Network Provider
            </p>
            <div className="flex flex-wrap gap-2">
              {NETWORK_OPTIONS.map((n) => {
                const active = network === n.key;
                return (
                  <button
                    key={n.key}
                    type="button"
                    onClick={() => setNetwork(n.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                        : "border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#070d18] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#101c30]"
                    }`}
                  >
                    {n.dot && <span className={`h-2 w-2 rounded-full ${n.dot}`} />}
                    {n.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Order Status */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Order Status
            </p>
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((s) => {
                const active = status === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStatus(s.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                        : "border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#070d18] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#101c30]"
                    }`}
                  >
                    {s.dot && <span className={`h-2 w-2 rounded-full ${s.dot}`} />}
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 dark:border-[#162740] bg-slate-50/70 dark:bg-[#070d18]/60 px-6 py-3.5">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-[#1e2e4a] bg-white dark:bg-[#0b1322] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{downloading ? "Exporting…" : "Download Excel"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
