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
  Shuffle,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import { AdminSpinPoolPricingCard } from "@/components/admin/spin-pool-pricing-card";

interface CodeRow {
  id: string;
  code: string;
  gbAmount: number;
  source: string;
  status: string;
  note: string | null;
  redeemedPhone: string | null;
  redeemedNet: string | null;
  redeemedByName?: string | null;
  redeemedByEmail?: string | null;
  orderId: number | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

interface PromoBannerState {
  title: string;
  requiredOrders: number;
  windowStartHour: number;
  windowEndHour: number;
  windowStartText?: string;
  windowEndText?: string;
  channelUrl: string;
  howItWorks: string;
  resetVersion?: number;
}

interface ClaimRuleState {
  enabled: boolean;
  minOrders: number;
  window: "ALL_TIME" | "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS";
  appliesTo: "ADMIN_ONLY" | "ALL_CODES";
}

interface WinnerRow {
  id: string;
  userLabel: string;
  userEmail: string;
  spinDate: string;
  gbWon: number;
  code: string | null;
  createdAt: string;
}

interface RankingRow {
  userId: string;
  name: string;
  email: string;
  roleType: "CUSTOMER" | "AGENT" | "SUB_AGENT";
  codesWon: number;
  totalGbWon: number;
}

interface AdminFreeDataResponse {
  enabled: boolean;
  storefrontSpinEnabled: boolean;
  redeemEnabled: boolean;
  promoBanner?: PromoBannerState;
  claimRule?: ClaimRuleState;
  stats: {
    totalCodes: number;
    activeCodes: number;
    redeemedCodes: number;
    totalSpins: number;
    won1Gb: number;
    won2Gb: number;
  };
  codes: CodeRow[];
  winners?: WinnerRow[];
  rankings?: RankingRow[];
}

const PRESET_SIZES = [1, 2, 3, 5, 10] as const;

export default function AdminFreeDataPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminFreeDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Multi-size shuffled generator form
  const [sizeQuantities, setSizeQuantities] = useState<Record<number, string>>({
    1: "10",
    2: "5",
    3: "",
    5: "1",
    10: "",
  });
  const [lastBatch, setLastBatch] = useState<Array<{ code: string; gbAmount: number }>>([]);
  const [note, setNote] = useState("");
  const [expiryDays, setExpiryDays] = useState("30");
  const [generating, setGenerating] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [togglingStorefrontSpin, setTogglingStorefrontSpin] = useState(false);
  const [togglingRedeem, setTogglingRedeem] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [resettingBannerViews, setResettingBannerViews] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [claimRule, setClaimRule] = useState<ClaimRuleState>({
    enabled: false,
    minOrders: 1,
    window: "ALL_TIME",
    appliesTo: "ADMIN_ONLY",
  });
  const [minOrdersInput, setMinOrdersInput] = useState("1");
  const [requiredOrdersInput, setRequiredOrdersInput] = useState("5");
  const [banner, setBanner] = useState<PromoBannerState>({
    title: "Afternoon promo code drops soon",
    requiredOrders: 5,
    windowStartHour: 12,
    windowEndHour: 18,
    windowStartText: "",
    windowEndText: "",
    channelUrl: "",
    howItWorks:
      "Place the required number of orders during the promo window to qualify for free MTN data promo codes dropped in our channel. Redeem codes on Buy Now → Free Data.",
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rankGroup, setRankGroup] = useState<"ALL" | "AGENT" | "SUB_AGENT" | "CUSTOMER">("ALL");
  const [rankSort, setRankSort] = useState<"codes" | "gb">("codes");
  const [showRankings, setShowRankings] = useState(false);
  const [showRecentWinners, setShowRecentWinners] = useState(false);
  const [selectedCodeIds, setSelectedCodeIds] = useState<Set<string>>(new Set());
  const [deletingCodes, setDeletingCodes] = useState(false);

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
        const json: AdminFreeDataResponse = await res.json();
        setData(json);
        if (json.promoBanner) {
          setBanner(json.promoBanner);
          setRequiredOrdersInput(String(json.promoBanner.requiredOrders ?? 5));
        }
        if (json.claimRule) {
          setClaimRule(json.claimRule);
          setMinOrdersInput(String(json.claimRule.minOrders ?? 1));
        }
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

  const handleSaveClaimRule = async (nextRule?: ClaimRuleState) => {
    const parsedMin = Math.max(1, Math.min(500, Math.floor(Number(minOrdersInput) || 1)));
    const payload: ClaimRuleState = nextRule
      ? { ...nextRule, minOrders: parsedMin }
      : { ...claimRule, minOrders: parsedMin };
    setSavingRule(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_claim_rule", claimRule: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save claim condition.", "error");
        return;
      }
      if (json.claimRule) {
        setClaimRule(json.claimRule);
        setMinOrdersInput(String(json.claimRule.minOrders ?? 1));
      }
      toast(json.message || "Claim condition saved!", "success");
    } finally {
      setSavingRule(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedReq = Math.max(1, Math.min(100, Math.floor(Number(requiredOrdersInput) || 1)));
    const payload: PromoBannerState = { ...banner, requiredOrders: parsedReq };
    setBanner(payload);
    setRequiredOrdersInput(String(parsedReq));
    setSavingBanner(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_banner", banner: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save promo banner.", "error");
        return;
      }
      toast(json.message || "Promo banner saved!", "success");
    } finally {
      setSavingBanner(false);
    }
  };

  const handleResetBannerViews = async () => {
    setResettingBannerViews(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_banner_views" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to reset banner views.", "error");
        return;
      }
      if (json.promoBanner) {
        setBanner(json.promoBanner);
      }
      toast(json.message || "Banner views reset — users will see it again!", "success");
    } finally {
      setResettingBannerViews(false);
    }
  };

  const handleToggleRedeem = async () => {
    if (!data) return;
    setTogglingRedeem(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_redeem", enabled: !data.redeemEnabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update Free Data setting.", "error");
        return;
      }
      setData((prev) => (prev ? { ...prev, redeemEnabled: json.redeemEnabled } : prev));
      toast(json.message, "success");
    } finally {
      setTogglingRedeem(false);
    }
  };

  const handleToggleStorefrontSpin = async () => {
    if (!data) return;
    setTogglingStorefrontSpin(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_storefront_spin",
          enabled: !data.storefrontSpinEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to update setting.", "error");
        return;
      }
      setData((prev) =>
        prev ? { ...prev, storefrontSpinEnabled: json.storefrontSpinEnabled } : prev
      );
      toast(json.message, "success");
    } finally {
      setTogglingStorefrontSpin(false);
    }
  };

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

  const mixEntries = PRESET_SIZES.map((gb) => ({
    gbAmount: gb,
    quantity: Math.max(0, Math.floor(Number(sizeQuantities[gb]) || 0)),
  })).filter((m) => m.quantity > 0);
  const totalMixCount = mixEntries.reduce((sum, m) => sum + m.quantity, 0);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalMixCount === 0) {
      toast("Enter a quantity for at least one data size.", "error");
      return;
    }
    if (totalMixCount > 500) {
      toast("Maximum 500 codes per batch.", "error");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          mix: mixEntries,
          note: note.trim(),
          expiryDays: expiryDays.trim() ? Number(expiryDays) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to generate codes.", "error");
        return;
      }
      if (Array.isArray(json.codes)) {
        setLastBatch(json.codes);
      }
      toast(json.message || "Shuffled codes generated!", "success");
      setNote("");
      void load(statusFilter, search);
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteCodes = async (ids: string[]) => {
    if (ids.length === 0) return;
    const confirmed = window.confirm(
      ids.length === 1
        ? "Delete this Free Data code permanently?"
        : `Delete ${ids.length} selected Free Data code(s) permanently?`
    );
    if (!confirmed) return;
    setDeletingCodes(true);
    try {
      const res = await fetch("/api/admin/free-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(json.error || "Failed to delete code(s).", "error");
        return;
      }
      toast(json.message || `Deleted ${ids.length} code(s).`, "success");
      setSelectedCodeIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      void load(statusFilter, search);
    } finally {
      setDeletingCodes(false);
    }
  };

  const visibleCodes = data?.codes || [];
  const allCodesSelected =
    visibleCodes.length > 0 && visibleCodes.every((c) => selectedCodeIds.has(c.id));

  const toggleSelectAllCodes = () => {
    setSelectedCodeIds((prev) => {
      const next = new Set(prev);
      if (allCodesSelected) {
        for (const c of visibleCodes) next.delete(c.id);
      } else {
        for (const c of visibleCodes) next.add(c.id);
      }
      return next;
    });
  };

  const toggleSelectCode = (id: string) => {
    setSelectedCodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  const randomizeTable = () => {
    setData((prev) => {
      if (!prev || prev.codes.length < 2) return prev;
      const shuffled = [...prev.codes];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
      return { ...prev, codes: shuffled };
    });
    toast("Table randomized!", "success");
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
      "Code,GB,Source,Status,RedeemedPhone,Network,RedeemedByName,RedeemedByEmail,OrderId,Note,ExpiresAt,CreatedAt",
      ...rows.map((r) =>
        [
          r.code,
          r.gbAmount,
          r.source,
          r.status,
          r.redeemedPhone || "",
          r.redeemedNet || "",
          `"${(r.redeemedByName || "").replace(/"/g, '""')}"`,
          r.redeemedByEmail || "",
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
              Bulk generate single-use Free Data codes and manage daily Spin &amp; Win (1 GB: 0.1% · 2 GB: 0.005%).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingRedeem || !data}
            onClick={handleToggleRedeem}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold cursor-pointer",
              data?.redeemEnabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
            )}
          >
            {data?.redeemEnabled ? "Free Data Button: ON" : "Free Data Button: OFF"}
          </button>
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
            disabled={togglingStorefrontSpin || !data}
            onClick={handleToggleStorefrontSpin}
            title={
              !data?.enabled
                ? "Master Spin & Win is OFF (both general and agent storefront are paused)"
                : "Show or hide Spin & Win on agent storefronts independently of the general Spin & Win"
            }
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold cursor-pointer",
              data?.storefrontSpinEnabled && data?.enabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
            )}
          >
            {data?.storefrontSpinEnabled
              ? data?.enabled
                ? "Agent Storefront Spin: ON"
                : "Agent Storefront Spin: ON (Master OFF)"
              : "Agent Storefront Spin: OFF"}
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

      {/* Storefront Spin & Win Prize Pool Pricing & Win Rate */}
      <AdminSpinPoolPricingCard />

      {/* Promo Drop Notice Banner Settings (shown on user dashboard when Free Data Button is ON) */}
      <form
        onSubmit={handleSaveBanner}
        className="rounded-2xl border border-indigo-200/80 bg-white p-5 dark:border-indigo-900/60 dark:bg-slate-900 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Promo Code Drop Notice Banner
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically shown on the user dashboard whenever <strong>Free Data Button</strong> is <strong>ON</strong>.
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase",
              data?.redeemEnabled
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
            )}
          >
            {data?.redeemEnabled ? "Visible to Users" : "Hidden (Free Data OFF)"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Banner Headline
            </label>
            <input
              type="text"
              value={banner.title}
              onChange={(e) => setBanner((b) => ({ ...b, title: e.target.value }))}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Required Orders
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={requiredOrdersInput}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d]/g, "");
                setRequiredOrdersInput(v);
              }}
              placeholder="5"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Start Time (free text)
              </label>
              <input
                type="text"
                value={banner.windowStartText ?? ""}
                onChange={(e) => setBanner((b) => ({ ...b, windowStartText: e.target.value }))}
                placeholder="e.g. 12:00 PM"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                End Time (free text)
              </label>
              <input
                type="text"
                value={banner.windowEndText ?? ""}
                onChange={(e) => setBanner((b) => ({ ...b, windowEndText: e.target.value }))}
                placeholder="e.g. 6:00 PM"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Channel Link (&ldquo;Join channel&rdquo; button)
            </label>
            <input
              type="url"
              value={banner.channelUrl}
              onChange={(e) => setBanner((b) => ({ ...b, channelUrl: e.target.value }))}
              placeholder="https://whatsapp.com/channel/..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              &ldquo;How it works&rdquo; Popup Text
            </label>
            <input
              type="text"
              value={banner.howItWorks}
              onChange={(e) => setBanner((b) => ({ ...b, howItWorks: e.target.value }))}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={savingBanner}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {savingBanner ? "Saving..." : "Save Notice Banner"}
          </button>
          <button
            type="button"
            disabled={resettingBannerViews}
            onClick={handleResetBannerViews}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-4 text-xs font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-900/40 disabled:opacity-50 cursor-pointer"
          >
            {resettingBannerViews ? "Resetting..." : "Reset Views"}
          </button>
        </div>
      </form>

      {/* Redemption Condition (Minimum Order Requirement) */}
      <div className="rounded-2xl border border-amber-200/80 bg-white p-5 dark:border-amber-900/50 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Code Claim Condition (Order Requirement)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Require users to have placed a minimum number of paid orders before they can redeem Free Data codes.
            </p>
          </div>
          <button
            type="button"
            disabled={savingRule}
            onClick={() => {
              const next = { ...claimRule, enabled: !claimRule.enabled };
              setClaimRule(next);
              void handleSaveClaimRule(next);
            }}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[11px] font-bold cursor-pointer disabled:opacity-50",
              claimRule.enabled
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            )}
          >
            {claimRule.enabled ? "Rule: ON" : "Rule: OFF"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Minimum Orders Required
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={minOrdersInput}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, "");
                setMinOrdersInput(digitsOnly);
              }}
              onBlur={() => {
                const clamped = Math.max(1, Math.min(500, Math.floor(Number(minOrdersInput) || 1)));
                setMinOrdersInput(String(clamped));
                setClaimRule((r) => ({ ...r, minOrders: clamped }));
              }}
              placeholder="1"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono font-bold dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Timeframe
            </label>
            <select
              value={claimRule.window}
              onChange={(e) =>
                setClaimRule((r) => ({
                  ...r,
                  window: e.target.value as ClaimRuleState["window"],
                }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL_TIME">All Time (at least once)</option>
              <option value="TODAY">Today</option>
              <option value="LAST_7_DAYS">Last 7 Days</option>
              <option value="LAST_30_DAYS">Last 30 Days</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Applies To
            </label>
            <select
              value={claimRule.appliesTo}
              onChange={(e) =>
                setClaimRule((r) => ({
                  ...r,
                  appliesTo: e.target.value === "ALL_CODES" ? "ALL_CODES" : "ADMIN_ONLY",
                }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ADMIN_ONLY">Admin-Generated Codes Only</option>
              <option value="ALL_CODES">All Codes (Admin + Spin)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={savingRule}
              onClick={() => void handleSaveClaimRule()}
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {savingRule ? "Saving..." : "Save Condition"}
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Generate Form — Multi-Size Randomly Distributed */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Bulk Generate Free Data Codes
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select how many codes of each size you want (e.g. 10×1GB, 5×2GB, 1×5GB). All generated codes are randomly shuffled.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSizeQuantities({ 1: "", 2: "", 3: "", 5: "", 10: "" })}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Clear counts
          </button>
        </div>

        {/* Package Size Quantities Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {PRESET_SIZES.map((gb) => {
            const qty = Math.max(0, Math.floor(Number(sizeQuantities[gb]) || 0));
            const active = qty > 0;
            return (
              <div
                key={gb}
                className={cn(
                  "rounded-xl border p-3 transition-colors",
                  active
                    ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10"
                    : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950"
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className={cn(
                      "text-xs font-extrabold",
                      active
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-slate-700 dark:text-slate-300"
                    )}
                  >
                    {gb} GB
                  </span>
                  {active && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {qty}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  max={500}
                  placeholder="0"
                  value={sizeQuantities[gb] ?? ""}
                  onChange={(e) =>
                    setSizeQuantities((prev) => ({ ...prev, [gb]: e.target.value }))
                  }
                  aria-label={`Quantity for ${gb} GB`}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            );
          })}
        </div>

        {/* Summary pill */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              totalMixCount > 500
                ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                : totalMixCount > 0
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            )}
          >
            Total: {totalMixCount} / 500 codes
          </span>
          {mixEntries.length > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              ({mixEntries.map((m) => `${m.quantity}×${m.gbAmount}GB`).join(", ")}) — randomly shuffled
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Expiry (Days, opt.)
            </label>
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
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Campaign Note
            </label>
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
              disabled={generating || totalMixCount <= 0 || totalMixCount > 500}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {generating ? "Generating..." : `Generate ${totalMixCount} Shuffled Codes`}
            </button>
          </div>
        </div>

        {lastBatch.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/30 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                Latest Shuffled Batch ({lastBatch.length} codes)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      lastBatch.map((b) => b.code).join("\n")
                    );
                    toast(`Copied ${lastBatch.length} shuffled codes (codes only)!`, "success");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  Copy Codes Only
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      lastBatch.map((b) => `${b.code} (${b.gbAmount}GB)`).join("\n")
                    );
                    toast(`Copied ${lastBatch.length} codes with sizes!`, "success");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  Copy With Sizes
                </button>
                <button
                  type="button"
                  onClick={() => setLastBatch([])}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {lastBatch.map((item) => (
                <span
                  key={item.code}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {item.code}
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                    {item.gbAmount}G
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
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
        <div className="flex flex-wrap items-center gap-2">
          {selectedCodeIds.size > 0 && (
            <button
              type="button"
              disabled={deletingCodes}
              onClick={() => void handleDeleteCodes(Array.from(selectedCodeIds))}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bulk Delete ({selectedCodeIds.size})
            </button>
          )}
          <button
            type="button"
            onClick={randomizeTable}
            disabled={!data?.codes.length || data.codes.length < 2}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700/60 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Randomize
          </button>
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

      {/* Win Rankings & Leaderboard */}
      {(() => {
        const filteredRanks = (data?.rankings || [])
          .filter((r) => (rankGroup === "ALL" ? true : r.roleType === rankGroup))
          .sort((a, b) =>
            rankSort === "gb"
              ? b.totalGbWon - a.totalGbWon || b.codesWon - a.codesWon
              : b.codesWon - a.codesWon || b.totalGbWon - a.totalGbWon
          );

        return (
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5">
              <div className="flex items-start justify-between gap-3 w-full sm:w-auto">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Win Rankings &amp; Leaderboard ({filteredRanks.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Top winners by most codes won and highest total data volume (GB).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRankings((v) => !v)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {showRankings ? "Hide" : "Show"}
                </button>
              </div>
              {showRankings && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                    {(
                      [
                        ["ALL", "All"],
                        ["AGENT", "Agents"],
                        ["SUB_AGENT", "Sub-Agents"],
                        ["CUSTOMER", "Customers"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setRankGroup(val)}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                          rankGroup === val
                            ? "bg-white text-indigo-700 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <select
                    value={rankSort}
                    onChange={(e) => setRankSort(e.target.value === "gb" ? "gb" : "codes")}
                    className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="codes">Sort: Most Codes Won</option>
                    <option value="gb">Sort: Most Data Volume (GB)</option>
                  </select>
                </div>
              )}
            </div>

            {showRankings && (filteredRanks.length === 0 ? (
              <p className="border-t border-slate-100 dark:border-slate-800 py-8 text-center text-xs text-slate-400">
                No winners recorded for this group yet.
              </p>
            ) : (
              <div className="border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                    <tr>
                      <th className="px-4 py-2.5 w-14">Rank</th>
                      <th className="px-4 py-2.5">Name / Email</th>
                      <th className="px-4 py-2.5">Group</th>
                      <th className="px-4 py-2.5 text-right">Codes Won</th>
                      <th className="px-4 py-2.5 text-right">Total Data Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRanks.slice(0, 50).map((r, idx) => (
                      <tr key={r.userId}>
                        <td className="px-4 py-2.5 font-mono font-black text-slate-700 dark:text-slate-200">
                          #{idx + 1}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-900 dark:text-white">{r.name}</p>
                          {r.email && r.email !== r.name && (
                            <p className="text-[11px] text-slate-400">{r.email}</p>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                              r.roleType === "SUB_AGENT"
                                ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                                : r.roleType === "CUSTOMER"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                                  : "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                            )}
                          >
                            {r.roleType === "SUB_AGENT"
                              ? "Sub-Agent"
                              : r.roleType === "CUSTOMER"
                                ? "Customer"
                                : "Agent"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {r.codesWon}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {r.totalGbWon} GB
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Recent Spin & Win Winners */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Recent Spin &amp; Win Winners ({data?.winners?.length ?? 0})
          </h2>
          <button
            type="button"
            onClick={() => setShowRecentWinners((v) => !v)}
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {showRecentWinners ? "Hide" : "Show"}
          </button>
        </div>
        {showRecentWinners && (!data?.winners?.length ? (
          <p className="border-t border-slate-100 dark:border-slate-800 py-8 text-center text-xs text-slate-400">
            No winners recorded yet.
          </p>
        ) : (
          <div className="border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-2.5">Customer / User</th>
                  <th className="px-4 py-2.5">Won</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Spin Date</th>
                  <th className="px-4 py-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.winners.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{w.userLabel}</p>
                      {w.userEmail && w.userEmail !== w.userLabel && (
                        <p className="text-[11px] text-slate-400">{w.userEmail}</p>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-emerald-600 dark:text-emerald-400">
                      {w.gbWon} GB
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {w.code || "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{w.spinDate}</td>
                    <td className="px-4 py-2.5 text-right text-slate-500 whitespace-nowrap">
                      {new Date(w.createdAt).toLocaleString(undefined, {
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
        ))}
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
                  <th className="px-3 py-3 w-9">
                    <input
                      type="checkbox"
                      checked={allCodesSelected}
                      onChange={toggleSelectAllCodes}
                      aria-label="Select all codes"
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Redeemed For</th>
                  <th className="px-4 py-3">Redeemed By</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.codes.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedCodeIds.has(c.id)}
                        onChange={() => toggleSelectCode(c.id)}
                        aria-label={`Select code ${c.code}`}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                    </td>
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
                    <td className="px-4 py-3">
                      {c.redeemedByName || c.redeemedByEmail ? (
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {c.redeemedByName || c.redeemedByEmail}
                          </p>
                          {c.redeemedByEmail && c.redeemedByEmail !== c.redeemedByName && (
                            <p className="text-[11px] text-slate-400">{c.redeemedByEmail}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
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
                        <button
                          type="button"
                          disabled={deletingCodes}
                          onClick={() => void handleDeleteCodes([c.id])}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-700/60 dark:bg-rose-500/15 dark:text-rose-300 cursor-pointer"
                          title="Delete code"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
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
