"use client";

import * as React from "react";
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { OrderDetailModal } from "@/components/admin/order-detail-modal";
import { useToast } from "@/components/toast";
import { formatDateTime, formatGHS } from "@/lib/types";
import { orderCode } from "@/lib/utils";

type StatusTab = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "ALL";

interface RefundRequestRow {
  id: string;
  orderId: number;
  userId: string;
  userName: string;
  userEmail: string;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  orderAmount: number;
  refundAmount: number;
  isStorefront: boolean;
  storefrontCode?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED_BY_USER";
  rejectionReason?: string | null;
  processedBy?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

export function RefundRequestsClient() {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<StatusTab>("PENDING");
  const [mode, setMode] = React.useState<"manual" | "auto">("manual");
  const [buttonEnabled, setButtonEnabled] = React.useState(true);
  const [savingButton, setSavingButton] = React.useState(false);
  const [rows, setRows] = React.useState<RefundRequestRow[]>([]);
  const [counts, setCounts] = React.useState({
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
    all: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [savingMode, setSavingMode] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busyAction, setBusyAction] = React.useState(false);

  // Reject dialog (supports single & bulk, optional reason)
  const [rejectIds, setRejectIds] = React.useState<string[]>([]);
  const [rejectReason, setRejectReason] = React.useState("");

  // Order detail modal
  const [viewOrderId, setViewOrderId] = React.useState<number | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/refund-requests?status=${tab}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load refund requests");
      setMode(json.mode === "auto" ? "auto" : "manual");
      if (typeof json.buttonEnabled === "boolean") setButtonEnabled(json.buttonEnabled);
      setCounts(json.counts || counts);
      setRows(Array.isArray(json.requests) ? json.requests : []);
      setSelected(new Set());
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load refund requests", "error");
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  const toggleButtonEnabled = async () => {
    const next = !buttonEnabled;
    setSavingButton(true);
    try {
      const res = await fetch("/api/admin/refund-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ buttonEnabled: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update setting");
      setButtonEnabled(next);
      toast(
        next
          ? "User Refund button turned ON"
          : "User Refund button turned OFF",
        "success"
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update setting", "error");
    } finally {
      setSavingButton(false);
    }
  };

  const toggleMode = async (next: "manual" | "auto") => {
    setSavingMode(true);
    try {
      const res = await fetch("/api/admin/refund-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update mode");
      setMode(next);
      toast(
        next === "auto"
          ? "Refund requests set to Auto-Approve"
          : "Refund requests set to Manual Approval",
        "success"
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update mode", "error");
    } finally {
      setSavingMode(false);
    }
  };

  const runAction = async (
    action: "approve" | "reject",
    ids: string[],
    reason?: string
  ) => {
    if (ids.length === 0) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/admin/refund-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids, reason: reason?.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      const verb = action === "approve" ? "approved" : "rejected";
      if (json.failed > 0) {
        toast(`${json.succeeded} ${verb}, ${json.failed} failed`, "error");
      } else {
        toast(
          `${json.succeeded} refund request${json.succeeded === 1 ? "" : "s"} ${verb} (email sent)`,
          "success"
        );
      }
      setRejectIds([]);
      setRejectReason("");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const pendingRows = rows.filter((r) => r.status === "PENDING");
  const allPendingSelected =
    pendingRows.length > 0 && pendingRows.every((r) => selected.has(r.id));

  const toggleSelectAll = () => {
    if (allPendingSelected) setSelected(new Set());
    else setSelected(new Set(pendingRows.map((r) => r.id)));
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refund Requests"
        description="Review Awaiting Verification refund requests. Approve credits refund & reverses all profits; reject notifies the user by email."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={load}
            disabled={loading}
            className="text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      {/* Approval Mode Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-5 w-5 text-brand-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Refund Approval Mode:{" "}
              <span className={mode === "auto" ? "text-emerald-600" : "text-amber-600"}>
                {mode === "auto" ? "Auto-Approve" : "Manual Approval"}
              </span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === "auto"
                ? "New Awaiting Verification refund requests are approved, refunded, and emailed immediately."
                : "New refund requests wait here for your approval or rejection before any funds move."}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1 self-start">
          <button
            type="button"
            disabled={savingMode}
            onClick={() => toggleMode("manual")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mode === "manual"
                ? "bg-amber-500 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            Manual Approve
          </button>
          <button
            type="button"
            disabled={savingMode}
            onClick={() => toggleMode("auto")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mode === "auto"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            Auto Approve
          </button>
        </div>
      </div>

      {/* User Refund Button ON/OFF Toggle */}
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            User Refund Button (Awaiting Verification):{" "}
            <span className={buttonEnabled ? "text-emerald-600" : "text-rose-500"}>
              {buttonEnabled ? "ON" : "OFF"}
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {buttonEnabled
              ? "Customers can see and click the Refund button (and Bulk Refund) on Awaiting Verification orders."
              : "Refund buttons are hidden from customers and new refund requests are blocked."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={buttonEnabled}
          disabled={savingButton}
          onClick={toggleButtonEnabled}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
            buttonEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
          }`}
        >
          <span
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
              buttonEnabled ? "left-[22px]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      {/* Tabs + Bulk Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "PENDING", label: "Pending", count: counts.pending },
              { key: "APPROVED", label: "Approved", count: counts.approved },
              { key: "REJECTED", label: "Rejected", count: counts.rejected },
              { key: "CANCELLED", label: "Cancelled", count: counts.cancelled },
              { key: "ALL", label: "All", count: counts.all },
            ] as Array<{ key: StatusTab; label: string; count: number }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === t.key
                  ? "bg-brand-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {selected.size} selected
            </span>
            <Button
              size="sm"
              disabled={busyAction}
              onClick={() => runAction("approve", Array.from(selected))}
              className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Bulk Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busyAction}
              onClick={() => {
                setRejectIds(Array.from(selected));
                setRejectReason("");
              }}
              className="h-8 text-xs font-bold border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-400 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5 mr-1" /> Bulk Reject
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-400">
            No {tab === "ALL" ? "" : tab.toLowerCase()} refund requests found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-slate-500">
                  <th className="px-3 py-3 w-8">
                    {pendingRows.length > 0 && (
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all pending"
                      />
                    )}
                  </th>
                  <th className="px-3 py-3 font-semibold">Order</th>
                  <th className="px-3 py-3 font-semibold">Customer</th>
                  <th className="px-3 py-3 font-semibold">Bundle</th>
                  <th className="px-3 py-3 font-semibold">Refund</th>
                  <th className="px-3 py-3 font-semibold">Destination</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Requested</th>
                  <th className="px-3 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setViewOrderId(r.orderId)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      {r.status === "PENDING" && (
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          onChange={() => toggleOne(r.id)}
                          aria-label={`Select ${orderCode(r.orderId)}`}
                        />
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold whitespace-nowrap text-indigo-600 dark:text-indigo-400 hover:underline">
                      {orderCode(r.orderId)}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.userName}</p>
                      <p className="text-[11px] text-slate-500">{r.userEmail}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="font-semibold">{r.network} {r.gbAmount}GB</span>
                      <p className="text-[11px] font-mono text-slate-500">{r.phoneNumber}</p>
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatGHS(r.refundAmount)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold">
                        {r.isStorefront ? "Storefront Payout" : "Main Wallet"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                            : r.status === "REJECTED"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400"
                              : r.status === "CANCELLED_BY_USER"
                                ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                        }`}
                      >
                        {r.status === "CANCELLED_BY_USER" ? "CANCELLED" : r.status}
                      </span>
                      {r.rejectionReason && (
                        <p className="mt-1 text-[10px] text-rose-600 dark:text-rose-400 max-w-[200px] truncate" title={r.rejectionReason}>
                          {r.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDateTime(r.requestedAt)}
                    </td>
                    <td
                      className="px-3 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {r.status === "PENDING" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            disabled={busyAction}
                            onClick={() => runAction("approve", [r.id])}
                            className="h-7 px-2.5 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyAction}
                            onClick={() => {
                              setRejectIds([r.id]);
                              setRejectReason("");
                            }}
                            className="h-7 px-2.5 text-[11px] font-bold border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-400 cursor-pointer"
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {r.processedBy || "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reject Reason Modal (Optional Reason) */}
      <Dialog
        open={rejectIds.length > 0}
        onClose={() => !busyAction && setRejectIds([])}
        title={`Reject ${rejectIds.length} Refund Request${rejectIds.length === 1 ? "" : "s"}`}
      >
        <div className="space-y-4 text-sm">
          <p className="text-xs text-slate-500">
            Optionally enter a reason. The customer will receive an email with this decision{rejectReason.trim() ? " and reason" : ""}.
          </p>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Rejection Reason (optional)
            </label>
            <Input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Order has already been sent to the network"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busyAction}
              onClick={() => setRejectIds([])}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busyAction}
              onClick={() => runAction("reject", rejectIds, rejectReason)}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
            >
              {busyAction ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Rejecting…
                </>
              ) : (
                "Confirm Reject"
              )}
            </Button>
          </div>
        </div>
      </Dialog>

      <OrderDetailModal
        orderId={viewOrderId}
        onClose={() => setViewOrderId(null)}
        onStatusChanged={load}
      />
    </div>
  );
}
