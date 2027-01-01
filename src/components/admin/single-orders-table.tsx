"use client";

import * as React from "react";
import { EmptyState, Spinner } from "@/components/shared";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime, formatGHS } from "@/lib/types";
import { orderCode } from "@/lib/utils";
import { ClipboardList, Store, Lock } from "lucide-react";
import { isStaleProviderLock } from "@/lib/provider-locks";

export interface AdminOrderRow {
  id: number;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  amount: number;
  adminAmount?: number;
  status: string;
  source?: string;
  externalReference?: string | null;
  providerReference?: string | null;
  failureReason?: string | null;
  createdAt: string;
  updatedAt?: string;
  batch?: { batchCode: string } | null;
  user?: { name: string; email: string } | null;
  apiCredential?: { name: string; keyPrefix: string } | null;
  storefrontOrder?: {
    seq: number;
    paymentReference: string;
    storefront: { name: string; slug: string };
  } | null;
  freeDataMeta?: {
    code: string;
    source: string;
    origin: "ADMIN" | "CUSTOMER";
    label: string;
  } | null;
}

function FreeDataBadge({
  meta,
}: {
  meta: NonNullable<AdminOrderRow["freeDataMeta"]>;
}) {
  const isSpin = meta.source === "SPIN";
  const isCustomer = meta.origin === "CUSTOMER";
  const cls = isSpin
    ? isCustomer
      ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
      : "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-300"
    : isCustomer
      ? "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300"
      : "border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300";

  return (
    <span
      title={`Code: ${meta.code}`}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${cls}`}
    >
      {meta.label}
    </span>
  );
}

export function SingleOrdersTable({
  orders,
  loading,
  selectedIds,
  onToggleSelectRow,
  onToggleSelectAll,
  onChangeStatus,
  onSelectOrder,
  displayStyle = "table",
}: {
  orders: AdminOrderRow[];
  loading: boolean;
  selectedIds?: Set<number>;
  onToggleSelectRow?: (id: number) => void;
  onToggleSelectAll?: () => void;
  onChangeStatus?: (orderId: number, status: string) => void;
  onSelectOrder?: (orderId: number) => void;
  displayStyle?: "cards" | "table";
}) {
  if (loading) {
    return (
      <div className="flex justify-center rounded-2xl border border-slate-100 bg-white py-12 dark:border-slate-800 dark:bg-slate-900">
        <Spinner className="h-6 w-6 text-brand-600" />
      </div>
    );
  }

  const allSelected = selectedIds && selectedIds.size === orders.length && orders.length > 0;

  return (
    <div className="rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      {orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No individual orders found"
          description="Try searching with a different phone number or adjust your status filters."
        />
      ) : displayStyle === "cards" ? (
        <div className="p-3 sm:p-4 space-y-3">
          {onToggleSelectRow && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleSelectAll}
                className="rounded border-slate-300 dark:border-white/20"
              />
              <span>Select all on this page ({orders.length})</span>
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {orders.map((o) => {
              const netTone =
                o.network === "MTN"
                  ? "bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300"
                  : o.network === "TELECEL"
                  ? "bg-red-100 text-red-800 border border-red-300 dark:bg-red-500/20 dark:text-red-300"
                  : "bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-500/20 dark:text-blue-300";

              return (
                <div
                  key={o.id}
                  onClick={() => onSelectOrder?.(o.id)}
                  className={`rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0B0E14] p-3.5 space-y-2.5 transition ${
                    onSelectOrder ? "cursor-pointer hover:border-indigo-400/60" : ""
                  } ${selectedIds?.has(o.id) ? "ring-2 ring-indigo-500/60 border-indigo-500/60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {onToggleSelectRow && (
                        <input
                          type="checkbox"
                          checked={selectedIds?.has(o.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => onToggleSelectRow(o.id)}
                          className="mt-0.5 rounded border-slate-300 dark:border-white/20"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                          {orderCode(o.id)}
                        </p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(o.createdAt)}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={o.status} />
                      {isStaleProviderLock(o) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" />
                          Stuck Lock
                        </span>
                      )}
                      {o.status === "PENDING" && o.failureReason?.startsWith("[Provider Failed]") && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-300">
                          Provider Failed
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {o.phoneNumber}
                    </p>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${netTone}`}>
                      {o.network}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs border-t border-slate-200/60 dark:border-slate-800 pt-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {o.gbAmount} GB
                    </span>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatGHS(o.adminAmount ?? o.amount)}
                      </span>
                      {o.freeDataMeta && <FreeDataBadge meta={o.freeDataMeta} />}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {o.user?.name || o.user?.email || "—"}
                    </span>
                    {o.storefrontOrder?.storefront?.name ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Store className="h-2.5 w-2.5" />
                        {o.storefrontOrder.storefront.name}
                      </span>
                    ) : o.batch?.batchCode ? (
                      <span className="font-mono text-[10px] shrink-0">{o.batch.batchCode}</span>
                    ) : null}
                  </div>

                  {onChangeStatus && (
                    <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                      <select
                        defaultValue=""
                        onChange={(ev) => {
                          if (ev.target.value) {
                            onChangeStatus(o.id, ev.target.value);
                            ev.target.value = "";
                          }
                        }}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 outline-none transition hover:border-brand-500 dark:border-white/10 dark:bg-[#11141D] dark:text-slate-100 cursor-pointer"
                      >
                        <option value="" disabled>Change Status ▾</option>
                        <option value="Pending">Undelivered</option>
                        <option value="Processing">Processing</option>
                        <option value="Processed">Delivered</option>
                        <option value="CANCELLED">Cancel and Refund</option>
                        <option value="FAILED">Failed and Refunded</option>
                        <option value="REFUNDED">Refunded and Re-imbursed</option>
                        <option value="AWAITING_VERIFICATION">Awaits Verification</option>
                        <option value="AWAITING_DELIVERY">Awaits Delivery</option>
                        <option value="MANUAL_IN_PROGRESS">Manual In-Progress</option>
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-sm text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                {onToggleSelectRow && (
                  <th className="px-3 py-3 w-8 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={onToggleSelectAll}
                      className="rounded border-slate-300 dark:border-white/20"
                    />
                  </th>
                )}
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Order</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Phone Number</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Network</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Bundle</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Amount</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Storefront</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Batch</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">User</th>
                {onChangeStatus && <th className="px-4 py-3 font-semibold whitespace-nowrap">Quick Status</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => onSelectOrder?.(o.id)}
                  className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 ${onSelectOrder ? "cursor-pointer" : ""}`}
                >
                  {onToggleSelectRow && (
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds?.has(o.id)}
                        onChange={() => onToggleSelectRow(o.id)}
                        className="rounded border-slate-300 dark:border-white/20"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                      {orderCode(o.id)}
                    </p>
                    <p className="text-[11px] text-slate-400">{formatDateTime(o.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                    {o.phoneNumber}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        o.network === "MTN"
                          ? "bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300"
                          : o.network === "TELECEL"
                          ? "bg-red-100 text-red-800 border border-red-300 dark:bg-red-500/20 dark:text-red-300"
                          : "bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-500/20 dark:text-blue-300"
                      }`}
                    >
                      {o.network}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold">{o.gbAmount} GB</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-semibold">{formatGHS(o.adminAmount ?? o.amount)}</span>
                      {o.freeDataMeta && <FreeDataBadge meta={o.freeDataMeta} />}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={o.status} />
                      {isStaleProviderLock(o) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" />
                          Stuck Lock
                        </span>
                      )}
                      {o.status === "PENDING" && o.failureReason?.startsWith("[Provider Failed]") && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-300">
                          Provider Failed
                        </span>
                      )}
                    </div>
                  </td>
                  {/* Storefront column */}
                  <td className="px-4 py-3">
                    {o.storefrontOrder ? (
                      <div className="flex items-start gap-1.5">
                        <Store className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                        <div className="min-w-0">
                          <p className="truncate max-w-[120px] text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {o.storefrontOrder.storefront.name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-400">
                            {o.storefrontOrder.paymentReference}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {o.batch?.batchCode ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {o.user ? (
                      <>
                        <p className="font-medium">{o.user.name}</p>
                        <p className="text-slate-400 truncate max-w-[120px]">{o.user.email}</p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  {onChangeStatus && (
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        defaultValue=""
                        onChange={(ev) => {
                          if (ev.target.value) {
                            onChangeStatus(o.id, ev.target.value);
                            ev.target.value = "";
                          }
                        }}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 outline-none transition hover:border-brand-500 dark:border-white/10 dark:bg-[#11141D] dark:text-slate-100 [&>option]:bg-white [&>option]:text-slate-900 dark:[&>option]:bg-[#11141D] dark:[&>option]:text-slate-100 cursor-pointer"
                      >
                        <option value="" disabled>Change Status ▾</option>
                        <option value="Pending">Undelivered</option>
                        <option value="Processing">Processing</option>
                        <option value="Processed">Delivered</option>
                        <option value="CANCELLED">Cancel and Refund</option>
                        <option value="FAILED">Failed and Refunded</option>
                        <option value="REFUNDED">Refunded and Re-imbursed</option>
                        <option value="AWAITING_VERIFICATION">Awaits Verification</option>
                        <option value="AWAITING_DELIVERY">Awaits Delivery</option>
                        <option value="MANUAL_IN_PROGRESS">Manual In-Progress</option>
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
