"use client";

import * as React from "react";
import {
  FileSpreadsheet,
  Calendar,
  Clock,
  Filter,
  Check,
  RotateCcw,
  Download,
  AlertCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/shared";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";
import { ORDER_STATUSES, STATUS_META } from "@/lib/types";

export type AdminExportType =
  | "orders"
  | "transactions"
  | "users"
  | "withdrawals"
  | "pricing";

export interface AdminExportModalProps {
  open: boolean;
  onClose: () => void;
  type: AdminExportType;
  initialStatus?: string;
  initialNetwork?: string;
  initialQ?: string;
  initialFrom?: string | null;
  initialTo?: string | null;
}

type PresetMode =
  | "today"
  | "yesterday"
  | "last24h"
  | "last7"
  | "last30"
  | "month"
  | "all"
  | "custom";

interface OptionDef {
  key: string;
  label: string;
  dotColor?: string;
}

interface DatasetConfig {
  title: string;
  subtitle: string;
  filePrefix: string;
  sheetLabel: string;
  showDateFilter: boolean;
  defaultPreset: PresetMode;
  networkLabel?: string;
  networks?: OptionDef[];
  statusLabel: string;
  statuses: OptionDef[];
  roleLabel?: string;
  roles?: OptionDef[];
  txTypes?: OptionDef[];
  sources?: OptionDef[];
  showGbFilter?: boolean;
  amountLabel?: string;
  searchPlaceholder: string;
  columns: Array<{ key: string; label: string }>;
  standardColumns: string[];
}

const DATASET_CONFIGS: Record<AdminExportType, DatasetConfig> = {
  orders: {
    title: "Export Orders to Excel",
    subtitle: "Filter admin orders by date, time, network, status, volume, and customize columns.",
    filePrefix: "admin-orders",
    sheetLabel: "Orders",
    showDateFilter: true,
    defaultPreset: "today",
    networkLabel: "Network Provider",
    networks: [
      { key: "MTN", label: "MTN", dotColor: "bg-amber-400" },
      { key: "TELECEL", label: "Telecel", dotColor: "bg-red-500" },
      { key: "AIRTELTIGO", label: "AT iShare", dotColor: "bg-blue-500" },
      { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time", dotColor: "bg-indigo-500" },
    ],
    statusLabel: "Order Status",
    statuses: ORDER_STATUSES.map((key) => ({
      key,
      label: STATUS_META[key]?.label ?? key.replaceAll("_", " "),
      dotColor: STATUS_META[key]?.dot ?? "bg-slate-400",
    })),
    sources: [
      { key: "ALL", label: "All Sources" },
      { key: "WEB", label: "Web Portal" },
      { key: "API", label: "API Integration" },
      { key: "STOREFRONT", label: "Storefront Orders" },
    ],
    showGbFilter: true,
    amountLabel: "Amount Range (GHS)",
    searchPlaceholder: "Order ID, phone, user name/email, or provider ref",
    columns: [
      { key: "id", label: "Order ID" },
      { key: "date", label: "Date & Time" },
      { key: "userName", label: "User" },
      { key: "userEmail", label: "Email" },
      { key: "phone", label: "Phone Number" },
      { key: "network", label: "Network" },
      { key: "gb", label: "Data Size (GB)" },
      { key: "amount", label: "Amount (GHS)" },
      { key: "status", label: "Status" },
      { key: "source", label: "Source" },
      { key: "provider", label: "Provider" },
      { key: "reference", label: "Provider Ref" },
      { key: "completedAt", label: "Delivered At" },
      { key: "failureReason", label: "Failure / Hold Reason" },
    ],
    standardColumns: ["id", "date", "userName", "phone", "network", "gb", "amount", "status"],
  },
  transactions: {
    title: "Export Transactions to Excel",
    subtitle: "Filter wallet deposits, debits, refunds, and adjustments with summary overview.",
    filePrefix: "admin-transactions",
    sheetLabel: "Transactions",
    showDateFilter: true,
    defaultPreset: "last30",
    statusLabel: "Transaction Status",
    statuses: [
      { key: "PENDING", label: "Pending Approval", dotColor: "bg-amber-500" },
      { key: "APPROVED", label: "Approved", dotColor: "bg-emerald-500" },
      { key: "REJECTED", label: "Rejected", dotColor: "bg-rose-500" },
    ],
    txTypes: [
      { key: "TOPUP", label: "Top Up" },
      { key: "DEBIT", label: "Debit" },
      { key: "REFUND", label: "Refund" },
      { key: "COMMISSION", label: "Commission" },
      { key: "ADJUSTMENT", label: "Adjustment" },
    ],
    amountLabel: "Amount Range (GHS)",
    searchPlaceholder: "Reference (PSK-…), note, user name or email",
    columns: [
      { key: "date", label: "Date & Time" },
      { key: "userName", label: "User" },
      { key: "userEmail", label: "Email" },
      { key: "type", label: "Type" },
      { key: "amount", label: "Amount (GHS)" },
      { key: "status", label: "Status" },
      { key: "reference", label: "Reference" },
      { key: "note", label: "Note" },
    ],
    standardColumns: ["date", "userName", "type", "amount", "status", "reference"],
  },
  users: {
    title: "Export Users to Excel",
    subtitle: "Filter registered users by role, status, signup date, and wallet balance.",
    filePrefix: "admin-users",
    sheetLabel: "Users",
    showDateFilter: true,
    defaultPreset: "all",
    roleLabel: "User Role",
    roles: [
      { key: "ADMIN", label: "Admin" },
      { key: "MANAGER", label: "Manager" },
      { key: "SECRETARY", label: "Secretary" },
      { key: "RESELLER", label: "Reseller" },
      { key: "AGENT", label: "Agent" },
      { key: "USER", label: "User" },
    ],
    statusLabel: "Account Status",
    statuses: [
      { key: "ACTIVE", label: "Active", dotColor: "bg-emerald-500" },
      { key: "DISABLED", label: "Disabled", dotColor: "bg-slate-400" },
      { key: "FROZEN", label: "Frozen", dotColor: "bg-sky-500" },
      { key: "PENDING_PAYMENT", label: "Pending Payment", dotColor: "bg-amber-500" },
    ],
    amountLabel: "Main Balance Range (GHS)",
    searchPlaceholder: "Name, email, or phone number",
    columns: [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone Number" },
      { key: "role", label: "Role" },
      { key: "status", label: "Status" },
      { key: "balance", label: "Main Balance (GHS)" },
      { key: "orders", label: "Total Orders" },
      { key: "lastLogin", label: "Last Login" },
      { key: "createdAt", label: "Registered At" },
    ],
    standardColumns: ["name", "email", "phone", "role", "status", "balance", "orders"],
  },
  withdrawals: {
    title: "Export Storefront Payouts",
    subtitle: "Filter reseller MoMo payout requests, fees, net amounts, and statuses.",
    filePrefix: "admin-storefront-payouts",
    sheetLabel: "Storefront Payouts",
    showDateFilter: true,
    defaultPreset: "last30",
    networkLabel: "MoMo Network",
    networks: [
      { key: "MTN", label: "MTN MoMo", dotColor: "bg-amber-400" },
      { key: "TELECEL", label: "Telecel Cash", dotColor: "bg-red-500" },
      { key: "AIRTELTIGO", label: "AT Money", dotColor: "bg-blue-500" },
    ],
    statusLabel: "Payout Status",
    statuses: [
      { key: "PENDING", label: "Pending Approval", dotColor: "bg-amber-500" },
      { key: "APPROVED", label: "Approved", dotColor: "bg-emerald-500" },
      { key: "REJECTED", label: "Rejected", dotColor: "bg-rose-500" },
    ],
    amountLabel: "Gross Amount Range (GHS)",
    searchPlaceholder: "Ref (CF-WD-…), MoMo number, account name, or email",
    columns: [
      { key: "reference", label: "Reference" },
      { key: "requestedAt", label: "Requested At" },
      { key: "processedAt", label: "Processed At" },
      { key: "userName", label: "Reseller" },
      { key: "userEmail", label: "Email" },
      { key: "storefront", label: "Storefront" },
      { key: "network", label: "MoMo Network" },
      { key: "phone", label: "MoMo Number" },
      { key: "accountName", label: "Account Name" },
      { key: "gross", label: "Gross (GHS)" },
      { key: "fee", label: "Fee (GHS)" },
      { key: "net", label: "Net Payout (GHS)" },
      { key: "status", label: "Status" },
      { key: "processedBy", label: "Processed By" },
      { key: "adminNote", label: "Admin Note" },
    ],
    standardColumns: ["reference", "requestedAt", "userName", "network", "phone", "gross", "fee", "net", "status"],
  },
  pricing: {
    title: "Export Pricing Profiles",
    subtitle: "Export pricing profiles and bundle tiers with per-GB rate breakdown.",
    filePrefix: "admin-pricing-profiles",
    sheetLabel: "Pricing Profiles",
    showDateFilter: false,
    defaultPreset: "all",
    roleLabel: "Profile Type",
    roles: [
      { key: "RETAIL", label: "Retail" },
      { key: "RESELLER", label: "Reseller" },
      { key: "WHOLESALE", label: "Wholesale" },
      { key: "MANAGER", label: "Manager" },
    ],
    statusLabel: "Profile Status",
    statuses: [
      { key: "ACTIVE", label: "Active", dotColor: "bg-emerald-500" },
      { key: "INACTIVE", label: "Inactive", dotColor: "bg-slate-400" },
    ],
    showGbFilter: true,
    amountLabel: "Price Range (GHS)",
    searchPlaceholder: "Profile name",
    columns: [
      { key: "profileName", label: "Profile Name" },
      { key: "profileType", label: "Profile Type" },
      { key: "active", label: "Active" },
      { key: "isDefault", label: "Default" },
      { key: "usersCount", label: "Users Assigned" },
      { key: "gb", label: "Bundle Size (GB)" },
      { key: "price", label: "Price (GHS)" },
      { key: "pricePerGb", label: "Price / GB (GHS)" },
      { key: "updatedAt", label: "Updated At" },
    ],
    standardColumns: ["profileName", "profileType", "usersCount", "gb", "price", "pricePerGb"],
  },
};

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatLocalTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function toIsoTimestamp(dateStr: string, timeStr: string, endOfDay = false): string | null {
  if (!dateStr) return null;
  const time = timeStr || (endOfDay ? "23:59:59" : "00:00:00");
  const formatted = time.length === 5 ? (endOfDay ? `${time}:59` : `${time}:00`) : time;
  const local = new Date(`${dateStr}T${formatted}`);
  return isNaN(local.getTime()) ? null : local.toISOString();
}

export function AdminExportModal({
  open,
  onClose,
  type,
  initialStatus,
  initialNetwork,
  initialQ,
  initialFrom,
  initialTo,
}: AdminExportModalProps) {
  const cfg = DATASET_CONFIGS[type];
  const { toast } = useToast();

  const [preset, setPreset] = React.useState<PresetMode>(cfg.defaultPreset);
  const [startDate, setStartDate] = React.useState("");
  const [startTime, setStartTime] = React.useState("00:00");
  const [endDate, setEndDate] = React.useState("");
  const [endTime, setEndTime] = React.useState("23:59");

  const [selectedNetworks, setSelectedNetworks] = React.useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([]);
  const [selectedRoles, setSelectedRoles] = React.useState<string[]>([]);
  const [selectedTxTypes, setSelectedTxTypes] = React.useState<string[]>([]);
  const [source, setSource] = React.useState("ALL");
  const [minGb, setMinGb] = React.useState("");
  const [maxGb, setMaxGb] = React.useState("");
  const [minAmount, setMinAmount] = React.useState("");
  const [maxAmount, setMaxAmount] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");

  const [format, setFormat] = React.useState<"xlsx" | "csv">("xlsx");
  const [includeSummary, setIncludeSummary] = React.useState(true);
  const [selectedColumns, setSelectedColumns] = React.useState<string[]>(() =>
    cfg.columns.map((c) => c.key)
  );
  const [showColumnsSection, setShowColumnsSection] = React.useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = React.useState(false);

  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [previewData, setPreviewData] = React.useState<{
    count: number;
    metric2Label: string;
    metric2Value: string;
    metric3Label: string;
    metric3Value: string;
  } | null>(null);
  const [exporting, setExporting] = React.useState(false);

  const applyPreset = React.useCallback((mode: PresetMode) => {
    setPreset(mode);
    const now = new Date();
    if (mode === "today") {
      const t = formatLocalDate(now);
      setStartDate(t);
      setStartTime("00:00");
      setEndDate(t);
      setEndTime("23:59");
    } else if (mode === "yesterday") {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const t = formatLocalDate(y);
      setStartDate(t);
      setStartTime("00:00");
      setEndDate(t);
      setEndTime("23:59");
    } else if (mode === "last24h") {
      const p = new Date(Date.now() - 24 * 3600 * 1000);
      setStartDate(formatLocalDate(p));
      setStartTime(formatLocalTime(p));
      setEndDate(formatLocalDate(now));
      setEndTime(formatLocalTime(now));
    } else if (mode === "last7") {
      const p = new Date(now);
      p.setDate(p.getDate() - 6);
      setStartDate(formatLocalDate(p));
      setStartTime("00:00");
      setEndDate(formatLocalDate(now));
      setEndTime("23:59");
    } else if (mode === "last30") {
      const p = new Date(now);
      p.setDate(p.getDate() - 29);
      setStartDate(formatLocalDate(p));
      setStartTime("00:00");
      setEndDate(formatLocalDate(now));
      setEndTime("23:59");
    } else if (mode === "month") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(formatLocalDate(first));
      setStartTime("00:00");
      setEndDate(formatLocalDate(now));
      setEndTime("23:59");
    } else if (mode === "all") {
      setStartDate("");
      setStartTime("");
      setEndDate("");
      setEndTime("");
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    setFormat("xlsx");
    setIncludeSummary(true);
    setSelectedColumns(cfg.columns.map((c) => c.key));
    setShowColumnsSection(false);
    setShowAdvancedFilters(false);
    setSelectedRoles([]);
    setSelectedTxTypes([]);
    setSource("ALL");
    setMinGb("");
    setMaxGb("");
    setMinAmount("");
    setMaxAmount("");
    setSelectedNetworks(initialNetwork ? [initialNetwork] : []);
    setSelectedStatuses(initialStatus ? [initialStatus] : []);
    setSearchQuery(initialQ || "");

    if (cfg.showDateFilter && (initialFrom || initialTo)) {
      setPreset("custom");
      if (initialFrom) {
        const d = new Date(initialFrom);
        setStartDate(formatLocalDate(d));
        setStartTime(formatLocalTime(d));
      } else {
        setStartDate("");
        setStartTime("");
      }
      if (initialTo) {
        const d = new Date(initialTo);
        setEndDate(formatLocalDate(d));
        setEndTime(formatLocalTime(d));
      } else {
        setEndDate("");
        setEndTime("");
      }
    } else {
      applyPreset(cfg.defaultPreset);
    }
  }, [open, cfg, initialNetwork, initialStatus, initialQ, initialFrom, initialTo, applyPreset]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const buildParams = React.useCallback(
    (isPreview = false) => {
      const p = new URLSearchParams();
      p.set("type", type);
      if (isPreview) {
        p.set("preview", "true");
      } else {
        p.set("format", format);
        if (format === "xlsx") p.set("includeSummary", includeSummary ? "true" : "false");
        if (selectedColumns.length < cfg.columns.length) p.set("columns", selectedColumns.join(","));
      }
      if (selectedNetworks.length) p.set("network", selectedNetworks.join(","));
      if (selectedStatuses.length) p.set("status", selectedStatuses.join(","));
      if (selectedRoles.length) p.set("role", selectedRoles.join(","));
      if (selectedTxTypes.length) p.set("txType", selectedTxTypes.join(","));
      if (cfg.sources && source !== "ALL") p.set("source", source);
      if (searchQuery.trim()) p.set("q", searchQuery.trim());
      if (cfg.showDateFilter) {
        const fIso = toIsoTimestamp(startDate, startTime, false);
        const tIso = toIsoTimestamp(endDate, endTime, true);
        if (fIso) p.set("from", fIso);
        if (tIso) p.set("to", tIso);
      }
      if (minGb.trim()) p.set("minGb", minGb.trim());
      if (maxGb.trim()) p.set("maxGb", maxGb.trim());
      if (minAmount.trim()) p.set("minAmount", minAmount.trim());
      if (maxAmount.trim()) p.set("maxAmount", maxAmount.trim());
      return p;
    },
    [
      type, format, includeSummary, selectedColumns, cfg,
      selectedNetworks, selectedStatuses, selectedRoles, selectedTxTypes,
      source, searchQuery, startDate, startTime, endDate, endTime,
      minGb, maxGb, minAmount, maxAmount,
    ]
  );

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    setPreviewLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/admin/export?${buildParams(true).toString()}`)
        .then((r) => r.json())
        .then((res) => {
          if (active && res && typeof res.count === "number") {
            setPreviewData({
              count: res.count,
              metric2Label: res.metric2Label || "Summary",
              metric2Value: res.metric2Value || "—",
              metric3Label: res.metric3Label || "Filter",
              metric3Value: res.metric3Value || "—",
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setPreviewLoading(false);
        });
    }, 260);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, buildParams]);

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    key: string
  ) => {
    setter((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      toast(`Preparing ${cfg.sheetLabel} ${format.toUpperCase()} export...`, "info");
      const res = await fetch(`/api/admin/export?${buildParams(false).toString()}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Failed to generate export");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.download = `${cfg.filePrefix}-${dateStamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast(`${cfg.sheetLabel} exported successfully!`, "success");
      onClose();
    } catch (err: any) {
      toast(err.message || "Export failed", "error");
    } finally {
      setExporting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 md:p-6 overflow-hidden">
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />

      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200/90 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0d1526]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {cfg.title}
                </h2>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                  Filter &amp; Customize
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {cfg.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-5 text-sm">
          {/* Date & Time Filter */}
          {cfg.showDateFilter && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Date &amp; Time Filter</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Time accurate to the minute
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: "today", label: "Today" },
                  { key: "yesterday", label: "Yesterday" },
                  { key: "last24h", label: "Last 24 Hours" },
                  { key: "last7", label: "Last 7 Days" },
                  { key: "last30", label: "Last 30 Days" },
                  { key: "month", label: "This Month" },
                  { key: "all", label: "All Time" },
                  { key: "custom", label: "Custom" },
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p.key as PresetMode)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      preset === p.key
                        ? "bg-indigo-600 font-semibold text-white shadow-xs"
                        : "border border-slate-200 bg-slate-50/80 text-slate-700 hover:border-indigo-300 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {preset !== "all" && (
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/[0.02] space-y-2.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        From (Start)
                      </label>
                      <div className="grid grid-cols-5 gap-2">
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => { setPreset("custom"); setStartDate(e.target.value); }}
                          className="col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                        />
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => { setPreset("custom"); setStartTime(e.target.value); }}
                          className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        To (End)
                      </label>
                      <div className="grid grid-cols-5 gap-2">
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => { setPreset("custom"); setEndDate(e.target.value); }}
                          className="col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                        />
                        <input
                          type="time"
                          value={endTime}
                          onChange={(e) => { setPreset("custom"); setEndTime(e.target.value); }}
                          className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/60 pt-2 dark:border-white/5">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-1">
                      <Clock className="h-3 w-3" /> Quick Time:
                    </span>
                    {[
                      { label: "Full Day", start: "00:00", end: "23:59" },
                      { label: "Morning", start: "06:00", end: "12:00" },
                      { label: "Afternoon", start: "12:00", end: "18:00" },
                      { label: "Evening", start: "18:00", end: "23:59" },
                    ].map((qt) => (
                      <button
                        key={qt.label}
                        type="button"
                        onClick={() => { setPreset("custom"); setStartTime(qt.start); setEndTime(qt.end); }}
                        className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 cursor-pointer"
                      >
                        {qt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Networks (orders & withdrawals) */}
          {cfg.networks && (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {cfg.networkLabel}
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedNetworks([])}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                    selectedNetworks.length === 0
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                  )}
                >
                  All
                </button>
                {cfg.networks.map((n) => {
                  const active = selectedNetworks.includes(n.key);
                  return (
                    <button
                      key={n.key}
                      type="button"
                      onClick={() => toggleItem(setSelectedNetworks, n.key)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-300"
                          : "border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                      )}
                    >
                      {n.dotColor && <span className={cn("h-2 w-2 rounded-full", n.dotColor)} />}
                      <span>{n.label}</span>
                      {active && <Check className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Roles / Profile Types (users & pricing) */}
          {cfg.roles && (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {cfg.roleLabel}
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedRoles([])}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                    selectedRoles.length === 0
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                  )}
                >
                  All
                </button>
                {cfg.roles.map((r) => {
                  const active = selectedRoles.includes(r.key);
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => toggleItem(setSelectedRoles, r.key)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-300"
                          : "border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                      )}
                    >
                      <span>{r.label}</span>
                      {active && <Check className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Transaction Types (transactions) */}
          {cfg.txTypes && (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Transaction Type
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedTxTypes([])}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                    selectedTxTypes.length === 0
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                  )}
                >
                  All Types
                </button>
                {cfg.txTypes.map((t) => {
                  const active = selectedTxTypes.includes(t.key);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => toggleItem(setSelectedTxTypes, t.key)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-300"
                          : "border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                      )}
                    >
                      <span>{t.label}</span>
                      {active && <Check className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Status Filter */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {cfg.statusLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedStatuses([])}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                  selectedStatuses.length === 0
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                )}
              >
                All Statuses
              </button>
              {cfg.statuses.map((s) => {
                const active = selectedStatuses.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleItem(setSelectedStatuses, s.key)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                      active
                        ? "border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-300"
                        : "border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
                    )}
                  >
                    {s.dotColor && <span className={cn("h-2 w-2 rounded-full", s.dotColor)} />}
                    <span>{s.label}</span>
                    {active && <Check className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Additional Filters */}
          <div className="border-t border-slate-100 pt-3 dark:border-white/5">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="flex w-full items-center justify-between py-1 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Additional Filters (Search{cfg.showGbFilter ? ", Volume" : ""}, Amount{cfg.sources ? ", Source" : ""})
              </span>
              {showAdvancedFilters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showAdvancedFilters && (
              <div className="mt-3 space-y-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Search</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={cfg.searchPlaceholder}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                    />
                  </div>
                </div>

                {cfg.sources && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Source</label>
                    <div className="flex flex-wrap gap-1.5">
                      {cfg.sources.map((src) => (
                        <button
                          key={src.key}
                          type="button"
                          onClick={() => setSource(src.key)}
                          className={cn(
                            "rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                            source === src.key
                              ? "bg-slate-800 text-white font-semibold dark:bg-white dark:text-slate-900"
                              : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                          )}
                        >
                          {src.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {cfg.showGbFilter && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Bundle Size (GB)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        placeholder="Min GB"
                        value={minGb}
                        onChange={(e) => setMinGb(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                      />
                      <input
                        type="number"
                        placeholder="Max GB"
                        value={maxGb}
                        onChange={(e) => setMaxGb(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {cfg.amountLabel || "Amount Range (GHS)"}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Min GHS"
                      value={minAmount}
                      onChange={(e) => setMinAmount(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Max GHS"
                      value={maxAmount}
                      onChange={(e) => setMaxAmount(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#090f1d] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Columns */}
          <div className="border-t border-slate-100 pt-3 dark:border-white/5">
            <button
              type="button"
              onClick={() => setShowColumnsSection(!showColumnsSection)}
              className="flex w-full items-center justify-between py-1 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Customize Spreadsheet Columns ({selectedColumns.length} selected)
              </span>
              {showColumnsSection ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showColumnsSection && (
              <div className="mt-2.5 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-2 text-xs dark:border-white/5">
                  <span className="text-slate-500">Pick columns to include:</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedColumns(cfg.columns.map((c) => c.key))}
                      className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedColumns(cfg.standardColumns)}
                      className="text-xs font-semibold text-slate-500 hover:underline dark:text-slate-400 cursor-pointer"
                    >
                      Standard
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {cfg.columns.map((col) => (
                    <label key={col.key} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selectedColumns.includes(col.key)}
                        onChange={() => toggleItem(setSelectedColumns, col.key)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Format + Summary toggle */}
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 dark:border-white/5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Export Format:</span>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setFormat("xlsx")}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer",
                    format === "xlsx" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-400"
                  )}
                >
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("csv")}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer",
                    format === "csv" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-600 dark:text-slate-400"
                  )}
                >
                  CSV (.csv)
                </button>
              </div>
            </div>
            {format === "xlsx" && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeSummary}
                  onChange={(e) => setIncludeSummary(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Include Summary Overview Tab</span>
              </label>
            )}
          </div>

          {/* Live Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Live Matching Summary
              </span>
              {previewLoading && (
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Spinner className="h-3 w-3" /> Updating…
                </span>
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-slate-100 bg-white p-2.5 dark:border-white/5 dark:bg-[#080d19]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Matching Rows</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                  {previewData ? previewData.count.toLocaleString() : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-white p-2.5 dark:border-white/5 dark:bg-[#080d19]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{previewData?.metric2Label || "Summary"}</div>
                <div className="mt-0.5 text-base font-bold text-indigo-600 dark:text-indigo-400">
                  {previewData ? previewData.metric2Value : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-white p-2.5 dark:border-white/5 dark:bg-[#080d19]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{previewData?.metric3Label || "Breakdown"}</div>
                <div className="mt-0.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {previewData ? previewData.metric3Value : "—"}
                </div>
              </div>
            </div>
            {previewData && previewData.count === 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>No records match these filters. Adjust your date range or filters.</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-3.5 dark:border-white/5 dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={() => {
              applyPreset(cfg.defaultPreset);
              setSelectedNetworks([]);
              setSelectedStatuses([]);
              setSelectedRoles([]);
              setSelectedTxTypes([]);
              setSource("ALL");
              setMinGb("");
              setMaxGb("");
              setMinAmount("");
              setMaxAmount("");
              setSearchQuery("");
            }}
            className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Filters</span>
          </button>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={exporting}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExport}
              disabled={exporting || (previewData !== null && previewData.count === 0)}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
            >
              {exporting ? (
                <>
                  <Spinner className="h-3.5 w-3.5" />
                  <span>Exporting…</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    Download {format === "csv" ? "CSV" : "Excel"}
                    {previewData && previewData.count > 0 ? ` (${previewData.count})` : ""}
                  </span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Convenience button matching the emerald "Export Excel" button style. */
export function AdminExportExcelButton({
  type,
  label = "Export Excel",
  initialStatus,
  initialNetwork,
  initialQ,
  initialFrom,
  initialTo,
}: {
  type: AdminExportType;
  label?: string;
  initialStatus?: string;
  initialNetwork?: string;
  initialQ?: string;
  initialFrom?: string | null;
  initialTo?: string | null;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shadow-sm hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all cursor-pointer whitespace-nowrap"
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        {label}
      </button>
      <AdminExportModal
        open={open}
        onClose={() => setOpen(false)}
        type={type}
        initialStatus={initialStatus}
        initialNetwork={initialNetwork}
        initialQ={initialQ}
        initialFrom={initialFrom}
        initialTo={initialTo}
      />
    </>
  );
}
