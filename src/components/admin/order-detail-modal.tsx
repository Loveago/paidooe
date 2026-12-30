"use client";

import * as React from "react";
import { X, Clock, User, Store, Code2, Globe, Layers, AlertTriangle, CheckCircle2, XCircle, Copy, Lock, Unlock } from "lucide-react";
import { Spinner } from "@/components/shared";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime, formatGHS, getOrderPaymentStatusLabel } from "@/lib/types";
import { orderCode } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { isStaleProviderLock, getProviderLockAgeMinutes } from "@/lib/provider-locks";

interface OrderDetailData {
  id: number;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  amount: number;
  status: string;
  source?: string;
  provider?: string | null;
  externalReference?: string | null;
  providerReference?: string | null;
  failureReason?: string | null;
  isSandbox?: boolean;
  exportCount?: number;
  lastExportedAt?: string | null;
  lastExportedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    username?: string | null;
    email: string;
    phone?: string | null;
    role: string;
  } | null;
  dataPackage?: {
    id: string;
    name: string;
    description?: string | null;
  } | null;
  batch?: {
    id: string;
    batchCode: string;
    status: string;
  } | null;
  apiCredential?: {
    name: string;
    keyPrefix: string;
  } | null;
  storefrontOrder?: {
    seq: number;
    paymentReference: string;
    customerName?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
    sellingPriceGHS?: number;
    costPriceGHS?: number;
    profitGHS?: number;
    storefront: { name: string; slug: string };
  } | null;
  statusHistory?: Array<{
    id: string;
    status: string;
    previousStatus?: string | null;
    note?: string | null;
    changedBy?: string | null;
    createdAt: string;
  }>;
  apiLogs?: Array<{
    id: number;
    provider: string;
    action: string;
    statusCode?: number | null;
    success: boolean;
    errorMessage?: string | null;
    durationMs?: number | null;
    createdAt: string;
  }>;
  profitAnalysis?: Array<{
    label: string;
    profit: number | null;
    sp: number;
    cp: number | null;
    detail?: string;
    reversed?: boolean;
  }>;
  refundDebits?: Array<{
    label: string;
    amount: number;
    detail?: string;
    createdAt?: string;
  }>;
}

function resolveOrigin(order: OrderDetailData): {
  label: string;
  detail?: string;
  icon: React.ElementType;
  tone: string;
} {
  if (order.storefrontOrder?.storefront) {
    return {
      label: `Storefront: ${order.storefrontOrder.storefront.name}`,
      detail: `/${order.storefrontOrder.storefront.slug} · Ref: ${order.storefrontOrder.paymentReference}`,
      icon: Store,
      tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    };
  }
  if (order.apiCredential) {
    return {
      label: `API: ${order.apiCredential.name}`,
      detail: `Key prefix: ${order.apiCredential.keyPrefix}...`,
      icon: Code2,
      tone: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30",
    };
  }
  if (order.externalReference?.startsWith("BUY-")) {
    return {
      label: "Buy Now (Paystack Checkout)",
      detail: `Shared Paystack / Order Ref: ${order.externalReference}`,
      icon: Globe,
      tone: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    };
  }
  if (order.batch) {
    return {
      label: "Bulk Purchase / Portal",
      detail: `Batch: ${order.batch.batchCode}`,
      icon: Layers,
      tone: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    };
  }
  return {
    label: order.source || "Portal",
    detail: "Direct user dashboard order",
    icon: Globe,
    tone: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30",
  };
}

export function OrderDetailModal({
  orderId,
  onClose,
  onStatusChanged,
}: {
  orderId: number | null;
  onClose: () => void;
  onStatusChanged?: () => void;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(false);
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [order, setOrder] = React.useState<OrderDetailData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const updateOrderStatus = async (nextStatus: string) => {
    if (!order) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: [order.id], status: nextStatus, force: true }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || "Failed to update order status", "error");
        return;
      }
      setOrder((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      toast(`Order status updated to ${nextStatus.replaceAll("_", " ")}`, "success");
      onStatusChanged?.();
    } catch {
      toast("Network error updating order status", "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const [unlocking, setUnlocking] = React.useState(false);

  const handleUnlockStaleLock = async () => {
    if (!order) return;
    const confirmed = window.confirm(
      "Verify with the provider first so this order is not double-delivered.\n\nUnlock this stuck dispatch lock?"
    );
    if (!confirmed) return;
    setUnlocking(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/unlock`, {
        method: "POST",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || "Failed to unlock order", "error");
        return;
      }
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              providerReference: null,
              failureReason: "Lock cleared manually by admin",
            }
          : prev
      );
      toast("Stuck dispatch lock cleared. Order is back in PENDING.", "success");
      onStatusChanged?.();
    } catch {
      toast("Network error unlocking order", "error");
    } finally {
      setUnlocking(false);
    }
  };

  React.useEffect(() => {
    if (!orderId) {
      setOrder(null);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/admin/orders/${orderId}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data?.error || "Failed to load order details");
          return;
        }
        setOrder(data.order);
      })
      .catch(() => {
        if (active) setError("Network error loading order details");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  React.useEffect(() => {
    if (!orderId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [orderId, onClose]);

  if (!orderId) return null;

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).then(() => toast(`${label} copied`, "success"));
  };

  const origin = order ? resolveOrigin(order) : null;
  const OriginIcon = origin?.icon ?? Globe;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-[#252B3B] shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                {orderCode(orderId)}
              </h2>
              {order && <StatusBadge status={order.status} />}
              {order && getOrderPaymentStatusLabel(order.status) && (
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                  Payment: {getOrderPaymentStatusLabel(order.status)}
                </span>
              )}
              {order?.isSandbox && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                  SANDBOX
                </span>
              )}
            </div>
            {order && (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 flex items-center gap-1.5">
                <Clock className="h-3 w-3" />
                Placed {formatDateTime(order.createdAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Spinner className="h-6 w-6 text-indigo-500" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-600 dark:text-rose-300">
              {error}
            </div>
          ) : order ? (
            <>
              {/* Origin Card */}
              {origin && (
                <div className={`rounded-xl border p-3.5 flex items-start gap-3 ${origin.tone}`}>
                  <OriginIcon className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-bold text-xs">{origin.label}</p>
                    {origin.detail && (
                      <p className="text-[11px] opacity-90 break-all mt-0.5">{origin.detail}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Stale Provider Lock Warning */}
              {isStaleProviderLock(order) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
                    <div className="min-w-0">
                      <p className="font-bold text-xs text-amber-900 dark:text-amber-200">
                        Stuck Dispatch Lock ({getProviderLockAgeMinutes(order)}m old)
                      </p>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5 break-all">
                        Locked by <span className="font-mono">{order.providerReference}</span>. This usually happens if a server reload interrupted an in-flight API call. Verify with the provider before unlocking to avoid double delivery.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={unlocking}
                    onClick={handleUnlockStaleLock}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {unlocking ? "Unlocking…" : "Unlock Order"}
                  </button>
                </div>
              )}

              {/* Key Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3">
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Recipient</p>
                  <button
                    type="button"
                    onClick={() => copyText(order.phoneNumber, "Phone number")}
                    className="mt-1 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1 hover:text-indigo-500 cursor-pointer"
                  >
                    {order.phoneNumber}
                    <Copy className="h-3 w-3 opacity-60" />
                  </button>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3">
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Network</p>
                  <p className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{order.network}</p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3">
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Bundle</p>
                  <p className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{order.gbAmount} GB</p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3">
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Amount</p>
                  <p className="mt-1 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatGHS(order.amount)}
                  </p>
                </div>
              </div>

              {/* Profit Analysis Breakdown */}
              {order.profitAnalysis && order.profitAnalysis.length > 0 && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-emerald-100/70 dark:bg-emerald-500/15 font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
                    <span>Profit Analysis</span>
                    <span className="text-[10px] font-mono opacity-80">SP = Selling · CP = Cost</span>
                  </div>
                  <div className="divide-y divide-emerald-200/70 dark:divide-emerald-500/20">
                    {order.profitAnalysis.map((row, idx) => (
                      <div
                        key={`${row.label}-${idx}`}
                        className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                          row.reversed ? "bg-rose-50/70 dark:bg-rose-950/25" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC] flex flex-wrap items-center gap-x-1.5">
                            <span>{row.label}</span>
                            <span>-</span>
                            <span
                              className={
                                row.reversed || (row.profit != null && row.profit < 0)
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-700 dark:text-emerald-400"
                              }
                            >
                              {row.profit != null ? row.profit.toFixed(2) : "—"}
                            </span>
                            <span>-</span>
                            <span>SP({row.sp.toFixed(2)})</span>
                            <span>-</span>
                            <span>CP({row.cp != null ? row.cp.toFixed(2) : "—"})</span>
                            {row.reversed && (
                              <span className="ml-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                Reversed
                              </span>
                            )}
                          </p>
                          {row.detail && (
                            <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] mt-0.5">
                              {row.detail}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {order.refundDebits && order.refundDebits.length > 0 && (
                    <div className="border-t border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20">
                      <div className="px-3.5 py-1.5 bg-rose-100/70 dark:bg-rose-500/15 text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-200">
                        Refunds &amp; Commission Debits
                      </div>
                      <div className="divide-y divide-rose-200/60 dark:divide-rose-500/20">
                        {order.refundDebits.map((d, idx) => (
                          <div
                            key={`${d.label}-${idx}`}
                            className="px-3.5 py-2 flex items-start justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {d.label}
                              </p>
                              {d.detail && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {d.detail}
                                </p>
                              )}
                            </div>
                            <span
                              className={`font-mono font-bold shrink-0 ${
                                d.amount < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-700 dark:text-emerald-400"
                              }`}
                            >
                              {d.amount < 0
                                ? `-GHS ${Math.abs(d.amount).toFixed(2)}`
                                : `+GHS ${d.amount.toFixed(2)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Account / Customer */}
              {order.user && (
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] p-3.5 space-y-1">
                  <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                    <User className="h-3 w-3" /> Account Owner
                  </p>
                  <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {order.user.name}
                    {order.user.username ? ` (@${order.user.username})` : ""} ·{" "}
                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {order.user.role}
                    </span>
                  </p>
                  <p className="text-[#475569] dark:text-[#94A3B8]">
                    {order.user.email}
                    {order.user.phone ? ` · ${order.user.phone}` : ""}
                  </p>
                </div>
              )}

              {/* Timestamps & References */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Placed At</p>
                  <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
                    {formatDateTime(order.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Last Updated</p>
                  <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
                    {formatDateTime(order.updatedAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Provider</p>
                  <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
                    {order.provider || "MANUAL / UNDISPATCHED"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">External / Paystack Ref</p>
                  <p className="font-mono text-[#0F172A] dark:text-[#F8FAFC] mt-0.5 break-all">
                    {order.externalReference || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Provider Reference</p>
                  <p className="font-mono text-[#0F172A] dark:text-[#F8FAFC] mt-0.5 break-all">
                    {order.providerReference || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Batch / Export</p>
                  <p className="font-mono text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
                    {order.batch?.batchCode || "—"}
                    {order.exportCount ? ` · Exported ${order.exportCount}x` : ""}
                  </p>
                </div>
              </div>

              {order.failureReason && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2 text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Note / Failure Reason</p>
                    <p className="mt-0.5 break-words">{order.failureReason}</p>
                  </div>
                </div>
              )}

              {/* Quick Status Change Actions */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] p-3.5 space-y-2">
                <p className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Change Order Status
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { value: "PENDING", label: "Undelivered" },
                    { value: "PROCESSING", label: "Processing" },
                    { value: "SUCCESS", label: "Delivered" },
                    { value: "CANCELLED", label: "Cancel and Refund" },
                    { value: "FAILED", label: "Failed and Refunded" },
                    { value: "REFUNDED", label: "Refunded and Re-imbursed" },
                    { value: "AWAITING_VERIFICATION", label: "Awaits Verification" },
                    { value: "AWAITING_DELIVERY", label: "Awaits Delivery" },
                    { value: "MANUAL_IN_PROGRESS", label: "Manual In-Progress" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={updatingStatus || order.status === opt.value}
                      onClick={() => updateOrderStatus(opt.value)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                        order.status === opt.value
                          ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                          : "border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] hover:border-indigo-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Timeline */}
              {order.statusHistory && order.statusHistory.length > 0 && (
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/40 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Status History
                  </div>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B] max-h-44 overflow-y-auto">
                    {order.statusHistory.map((h) => (
                      <div key={h.id} className="px-3.5 py-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{h.status}</span>
                          {h.note && (
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] break-words">{h.note}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Provider API Logs */}
              {order.apiLogs && order.apiLogs.length > 0 && (
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/40 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Provider API Logs
                  </div>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B] max-h-40 overflow-y-auto">
                    {order.apiLogs.map((l) => (
                      <div key={l.id} className="px-3.5 py-2 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          {l.success ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {l.provider} · {l.action} ({l.statusCode ?? "—"})
                            </p>
                            {l.errorMessage && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400 break-words">
                                {l.errorMessage}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                          {formatDateTime(l.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
