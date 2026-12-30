"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Gift,
  Plus,
  RefreshCw,
  Copy,
  Check,
  Search,
  Ban,
  CheckCircle2,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface CodeRow {
  id: string;
  code: string;
  gbAmount: number;
  source: string;
  status: string;
  note: string | null;
  redeemedPhone: string | null;
  redeemedNet: string | null;
  orderId: number | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

interface AdminFreeDataResponse {
  enabled: boolean;
  stats: {
    totalCodes: number;
    activeCodes: number;
    redeemedCodes: number;
    totalSpins: number;
    won1Gb: number;
    won2Gb: number;
  };
  codes: CodeRow[];
}

export default function AdminFreeDataPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminFreeDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Generator form
  const [gbAmount, setGbAmount] = useState<1 | 2>(1);
  const [quantity, setQuantity] = useState("10");
  const [note, setNote] = useState("");
  const [expiryDays, setExpiryDays] = useState("30");
  const [generating, setGenerating] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(
    async (st = statusFilter, q = search) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (st !== "ALL") params.set("status", st);
        if (q.trim()) params.set("search", q.trim());
        const res = await fetch(`/api/admin/free-data?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed");
        setData(await res.json());
      } catch {
        toast("Failed to load Free Data codes.", "error");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, search, toast]
  );

  useEffect(() => {
    void load(statusFilter, search);
  }, [statusFilter, search, load]);

  const handleToggleSpin = async () => {
    if (!data) return;
    setToggling(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_spin", enabled: !data.enabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update setting.", "error");
        return;
      }
      setData((prev) => (prev ? { ...prev, enabled: json.enabled } : prev));
      toast(json.message, "success");
    } finally {
      setToggling(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          gbAmount,
          quantity: Number(quantity) || 1,
          note: note.trim(),
          expiryDays: expiryDays.trim() ? Number(expiryDays) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to generate codes.", "error");
        return;
      }
      toast(json.message || "Codes generated!", "success");
      setNote("");
      void load(statusFilter, search);
    } finally {
      setGenerating(false);
    }
  };

  const handleSetCodeStatus = async (id: string, action: "disable" | "enable") => {
    const res = await fetch("/api/admin/free-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id }),
    });
    if (res.ok) {
      toast(action === "disable" ? "Code disabled." : "Code re-enabled.", "success");
      void load(statusFilter, search);
    }
  };

  const copyAllAvailable = async () => {
    const active = (data?.codes || []).filter((c) => c.status === "ACTIVE");
    if (active.length === 0) {
      toast("No active codes to copy.", "info");
      return;
    }
    await navigator.clipboard.writeText(active.map((c) => `${c.code} (${c.gbAmount}GB)`).join("\n"));
    toast(`Copied ${active.length} active code(s)!`, "success");
  };

  const exportCsv = () => {
    const rows = data?.codes || [];
    if (rows.length === 0) return;
    const csv = [
      "Code,GB,Source,Status,RedeemedPhone,Network,OrderId,Note,ExpiresAt,CreatedAt",
      ...rows.map((r) =>
        [
          r.code,
          r.gbAmount,
          r.source,
          r.status,
          r.redeemedPhone || "",
          r.redeemedNet || "",
          r.orderId ?? "",
          `"${(r.note || "").replace(/"/g, '""')}"`,
          r.expiresAt || "",
          r.createdAt,
        ].join(",")
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `free-data-codes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Free Data &amp; Spin &amp; Win
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bulk generate single-use Free Data codes and manage daily Spin &amp; Win (1 GB: 8% · 2 GB: 2%).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={toggling || !data}
            onClick={handleToggleSpin}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold cursor-pointer",
              data?.enabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
            )}
          >
            {data?.enabled ? "Spin & Win: ON" : "Spin & Win: OFF"}
          </button>
          <button
            type="button"
            onClick={() => load(statusFilter, search)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          { label: "Total Spins", val: data?.stats.totalSpins ?? 0 },
          { label: "1 GB Won", val: data?.stats.won1Gb ?? 0 },
          { label: "2 GB Won", val: data?.stats.won2Gb ?? 0 },
          { label: "Total Codes", val: data?.stats.totalCodes ?? 0 },
          { label: "Available", val: data?.stats.activeCodes ?? 0 },
          { label: "Redeemed", val: data?.stats.redeemedCodes ?? 0 },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {kpi.label}
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
              {kpi.val}
            </p>
          </div>
        ))}
      </div>

      {/* Bulk Generate Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Bulk Generate Free Data Codes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Data Size</label>
            <select
              value={gbAmount}
              onChange={(e) => setGbAmount(Number(e.target.value) === 2 ? 2 : 1)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={1}>1 GB Free Data</option>
              <option value={2}>2 GB Free Data</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Quantity (1–500)</label>
            <input
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Expiry (Days, opt.)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              placeholder="30"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Campaign Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Promo Giveaway"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {generating ? "Generating..." : "Generate Codes"}
            </button>
          </div>
        </div>
      </form>

      {/* Filters & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or phone..."
              className="h-9 w-56 rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Available (Active)</option>
            <option value="REDEEMED">Redeemed</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyAllAvailable}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Available
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-14">
            <Spinner className="h-6 w-6 text-emerald-600" />
          </div>
        ) : !data?.codes.length ? (
          <p className="py-12 text-center text-xs text-slate-400">No Free Data codes found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Redeemed For</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.codes.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                      {c.code}
                    </td>
                    <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400">
                      {c.gbAmount} GB
                    </td>
                    <td className="px-4 py-3">{c.source}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          c.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : c.status === "REDEEMED"
                              ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                        )}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {c.redeemedPhone
                        ? `${c.redeemedPhone} (${c.redeemedNet || ""})${c.orderId ? ` · #${c.orderId}` : ""}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{c.note || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(c.code);
                            setCopiedId(c.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
                          title="Copy code"
                        >
                          {copiedId === c.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        {c.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleSetCodeStatus(c.id, "disable")}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Ban className="h-3 w-3" /> Disable
                          </button>
                        )}
                        {c.status === "DISABLED" && (
                          <button
                            type="button"
                            onClick={() => handleSetCodeStatus(c.id, "enable")}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-[10px] font-bold text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Enable
                          </button>
                        )}
                      </div>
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
