"use client";

import * as React from "react";
import { Search, Filter, RefreshCw, ExternalLink, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner, EmptyState } from "@/components/shared";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime, formatGHS, sanitizeCustomerRefundNote } from "@/lib/types";

export function DeveloperOrdersPanel() {
  const [orders, setOrders] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [networkFilter, setNetworkFilter] = React.useState("ALL");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [selectedOrder, setSelectedOrder] = React.useState<any | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (networkFilter !== "ALL") params.set("network", networkFilter);
      if (search.trim()) params.set("reference", search.trim());

      const res = await fetch(`/v1/orders?${params.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setOrders(json.data.orders || []);
        setTotalPages(json.data.totalPages || 1);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, networkFilter, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search reference..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 w-48 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] pl-8 pr-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none [&>option]:bg-white dark:[&>option]:bg-[#11141D] [&>option]:text-[#0F172A] dark:[&>option]:text-[#F8FAFC]"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="PENDING">PENDING</option>
            <option value="PROCESSING">PROCESSING</option>
            <option value="FAILED">FAILED</option>
          </select>

          <select
            value={networkFilter}
            onChange={(e) => {
              setNetworkFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none [&>option]:bg-white dark:[&>option]:bg-[#11141D] [&>option]:text-[#0F172A] dark:[&>option]:text-[#F8FAFC]"
          >
            <option value="ALL">All Networks</option>
            <option value="MTN">MTN</option>
            <option value="TELECEL">Telecel</option>
            <option value="AIRTELTIGO">AirtelTigo</option>
          </select>
        </div>

        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3 py-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 hover:text-[#4F46E5] dark:hover:text-[#6366F1]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1]" /> Refresh
        </button>
      </div>

      {/* Orders Table */}
      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-8 w-8 text-[#4F46E5] dark:text-[#6366F1]" />
          </div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="h-12 w-12 rounded-xl bg-[#4F46E5]/10 dark:bg-[#6366F1]/10 border border-[#4F46E5]/20 dark:border-[#6366F1]/20 text-[#4F46E5] dark:text-[#6366F1] flex items-center justify-center mx-auto">
              <Search className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">No API orders found</p>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] max-w-sm mx-auto">
              Orders created via POST /v1/orders will appear here in real-time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider text-[11px] font-bold">
                <tr>
                  <th className="px-5 py-3.5">Order ID &amp; Ref</th>
                  <th className="px-4 py-3.5">Network &amp; Package</th>
                  <th className="px-4 py-3.5">Recipient</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Created At</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B]">
                {orders.map((o) => (
                  <tr key={o.orderId} className="hover:bg-[#F1F5F9]/60 dark:hover:bg-white/[0.03] transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-mono font-bold text-[#4F46E5] dark:text-[#6366F1]">{o.orderId}</p>
                      <p className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">{o.reference || "No ref"}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{o.network}</span>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">{o.package}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                      {o.recipient}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatGHS(o.amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-[#475569] dark:text-[#94A3B8] font-mono">
                      {formatDateTime(o.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => setSelectedOrder(o)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-2.5 py-1 text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] dark:border-[#252B3B] p-4 text-xs">
            <p className="text-[#475569] dark:text-[#94A3B8] font-mono">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] font-semibold text-[#0F172A] dark:text-[#F8FAFC] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] font-semibold text-[#0F172A] dark:text-[#F8FAFC] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#11141D] p-6 shadow-xl border border-[#E2E8F0] dark:border-[#252B3B]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#252B3B] pb-3">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">Order Details: {selectedOrder.orderId}</h3>
              <button onClick={() => setSelectedOrder(null)} className="text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] text-base">
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] p-4 font-mono">
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">Order ID</p>
                  <p className="font-bold text-[#4F46E5] dark:text-[#6366F1]">{selectedOrder.orderId}</p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">External Ref</p>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{selectedOrder.reference || "None"}</p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">Recipient</p>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{selectedOrder.recipient}</p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">Network &amp; Package</p>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedOrder.network} - {selectedOrder.package}
                  </p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">Amount Charged</p>
                  <p className="font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">{formatGHS(selectedOrder.amount)}</p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-[#94A3B8] uppercase text-[10px]">Status</p>
                  <div className="mt-0.5">
                    <StatusBadge status={selectedOrder.status} />
                  </div>
                </div>
              </div>

              {selectedOrder.failureReason && (
                <div className="rounded-lg border border-[#DC2626]/30 dark:border-[#EF4444]/30 bg-[#DC2626]/10 dark:bg-[#EF4444]/10 p-3 text-[#DC2626] dark:text-[#EF4444]">
                  <p className="font-bold">Failure Reason:</p>
                  <p className="mt-0.5">{sanitizeCustomerRefundNote(selectedOrder.failureReason, selectedOrder.amount)}</p>
                </div>
              )}

              <div className="space-y-1 text-[#475569] dark:text-[#94A3B8] pt-1 font-mono text-[11px]">
                <p>Created: {formatDateTime(selectedOrder.createdAt)}</p>
                {selectedOrder.completedAt && <p>Completed: {formatDateTime(selectedOrder.completedAt)}</p>}
                {selectedOrder.isSandbox && (
                  <p className="text-[#D97706] dark:text-[#F59E0B] font-semibold">Environment: SANDBOX (Test order)</p>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg bg-[#4F46E5] dark:bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] dark:hover:bg-[#4F46E5]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
