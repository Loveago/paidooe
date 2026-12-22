"use client";

import { EmptyState, Spinner } from "@/components/shared";
import { BatchStatusBadge, BatchStatsChips, type BatchStats } from "@/components/batches/batch-ui";
import { ProgressBar } from "@/components/ui/progress";
import { formatDateTime, formatGHS } from "@/lib/types";
import { Layers } from "lucide-react";

export interface BatchRow {
  id: string;
  batchCode: string;
  network: string;
  status: string;
  totalRecipients: number;
  totalGb: number;
  totalAmount: number;
  createdAt: string;
  user?: { name: string; email: string } | null;
  stats: BatchStats;
  progress: number;
}

export function BatchesTable({
  data,
  loading,
  onOpen,
  selectedIds,
  onToggleSelectRow,
  onToggleSelectAll,
  onChangeStatus,
  displayStyle = "table",
}: {
  data: BatchRow[];
  loading: boolean;
  onOpen: (b: BatchRow) => void;
  selectedIds?: Set<string>;
  onToggleSelectRow?: (id: string) => void;
  onToggleSelectAll?: () => void;
  onChangeStatus?: (batchId: string, action: string) => void;
  displayStyle?: "cards" | "table";
}) {
  if (loading) {
    return (
      <div className="flex justify-center rounded-2xl border border-slate-100 bg-white py-12 dark:border-slate-800 dark:bg-slate-900">
        <Spinner className="h-6 w-6 text-brand-600" />
      </div>
    );
  }

  const allSelected = selectedIds && selectedIds.size === data.length && data.length > 0;

  return (
    <div className="rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      {data.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No batches found"
          description="Batches group orders per network. Adjust the filters or wait for new orders."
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
              <span>Select all on this page ({data.length})</span>
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.map((b) => (
              <div
                key={b.id}
                onClick={() => onOpen(b)}
                className={`rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0B0E14] p-3.5 space-y-2.5 cursor-pointer hover:border-indigo-400/60 transition ${
                  selectedIds?.has(b.id) ? "ring-2 ring-indigo-500/60 border-indigo-500/60" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {onToggleSelectRow && (
                      <input
                        type="checkbox"
                        checked={selectedIds?.has(b.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggleSelectRow(b.id)}
                        className="mt-0.5 rounded border-slate-300 dark:border-white/20"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
                        {b.batchCode}
                      </p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(b.createdAt)}</p>
                    </div>
                  </div>
                  <BatchStatusBadge status={b.status} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {b.network} · {b.totalRecipients} recipient(s)
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatGHS(b.totalAmount)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <ProgressBar value={b.stats.completed + b.stats.cancelled} total={b.stats.total} />
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">{b.progress}%</span>
                  </div>
                  <BatchStatsChips stats={b.stats} />
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate border-t border-slate-200/60 dark:border-slate-800 pt-2">
                  {b.user?.name || b.user?.email || "—"}
                </div>

                {onChangeStatus && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <select
                      defaultValue=""
                      onChange={(ev) => {
                        if (ev.target.value) {
                          onChangeStatus(b.id, ev.target.value);
                          ev.target.value = "";
                        }
                      }}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 outline-none dark:border-white/10 dark:bg-[#11141D] dark:text-slate-100 cursor-pointer"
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
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-sm text-left">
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
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Batch</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">User</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Network</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Recipients</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Value</th>
                <th className="min-w-[180px] px-4 py-3 font-semibold whitespace-nowrap">Progress</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                {onChangeStatus && <th className="px-4 py-3 font-semibold whitespace-nowrap">Change Status</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.map((b) => (
                <tr
                  key={b.id}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  onClick={() => onOpen(b)}
                >
                  {onToggleSelectRow && (
                    <td className="px-3 py-3" onClick={(ev) => ev.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds?.has(b.id)}
                        onChange={() => onToggleSelectRow(b.id)}
                        className="rounded border-slate-300 dark:border-white/20"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold tracking-wide text-brand-600 dark:text-brand-400">
                      {b.batchCode}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{formatDateTime(b.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    {b.user ? (
                      <>
                        <p className="font-medium">{b.user.name}</p>
                        <p className="text-xs text-slate-500">{b.user.email}</p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">{b.network}</td>
                  <td className="px-4 py-3">{b.stats.total || b.totalRecipients}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{b.totalGb} GB</p>
                    <p className="text-xs text-slate-500">{formatGHS(b.totalAmount)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ProgressBar
                        value={b.stats.completed + b.stats.cancelled}
                        total={b.stats.total}
                        className="w-24"
                      />
                      <span className="text-xs font-semibold text-slate-500">{b.progress}%</span>
                    </div>
                    <BatchStatsChips stats={b.stats} className="mt-1.5" />
                  </td>
                  <td className="px-4 py-3">
                    <BatchStatusBadge status={b.status} />
                  </td>
                  {onChangeStatus && (
                    <td className="px-4 py-3" onClick={(ev) => ev.stopPropagation()}>
                      <select
                        defaultValue=""
                        onChange={(ev) => {
                          if (ev.target.value) {
                            onChangeStatus(b.id, ev.target.value);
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