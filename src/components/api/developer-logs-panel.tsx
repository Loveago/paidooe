"use client";

import * as React from "react";
import { Search, RefreshCw, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner, EmptyState } from "@/components/shared";
import { formatDateTime } from "@/lib/types";

export function DeveloperLogsPanel() {
  const [logs, setLogs] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [search, setSearch] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "25");
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/developer/logs?${params.toString()}`);
      const json = await res.json();
      setLogs(json.logs ?? []);
      setTotalPages(json.totalPages || 1);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8]" />
          <input
            type="text"
            placeholder="Search request ID, endpoint, or error..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] pl-8 pr-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3 py-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 hover:text-[#4F46E5] dark:hover:text-[#6366F1]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1]" /> Refresh
        </button>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-8 w-8 text-[#4F46E5] dark:text-[#6366F1]" />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="h-12 w-12 rounded-xl bg-[#4F46E5]/10 dark:bg-[#6366F1]/10 border border-[#4F46E5]/20 dark:border-[#6366F1]/20 text-[#4F46E5] dark:text-[#6366F1] flex items-center justify-center mx-auto">
              <Clock className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">No API traffic recorded yet</p>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] max-w-sm mx-auto">
              Live API calls will be logged here with HTTP codes, latency, and debug Request IDs.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider text-[11px] font-bold font-sans">
                <tr>
                  <th className="px-5 py-3.5">Method &amp; Status</th>
                  <th className="px-4 py-3.5">Endpoint</th>
                  <th className="px-4 py-3.5">Duration</th>
                  <th className="px-4 py-3.5">Request ID</th>
                  <th className="hidden px-4 py-3.5 md:table-cell">Client IP</th>
                  <th className="px-5 py-3.5 text-right font-sans">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B]">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F1F5F9]/60 dark:hover:bg-white/[0.03] transition-colors">
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                          l.success
                            ? "bg-[#15803D]/10 dark:bg-[#22C55E]/10 text-[#15803D] dark:text-[#22C55E] border-[#15803D]/30 dark:border-[#22C55E]/30"
                            : "bg-[#DC2626]/10 dark:bg-[#EF4444]/10 text-[#DC2626] dark:text-[#EF4444] border-[#DC2626]/30 dark:border-[#EF4444]/30"
                        }`}
                      >
                        {l.method} {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {l.endpoint}
                      {l.errorCode && (
                        <span className="ml-2 font-mono text-[10px] text-[#DC2626] dark:text-[#EF4444]">
                          ({l.errorCode})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[#475569] dark:text-[#94A3B8] font-sans">
                      {l.responseTimeMs ? `${l.responseTimeMs}ms` : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-[#475569] dark:text-[#94A3B8] text-[11px]">
                      {l.requestId || "—"}
                    </td>
                    <td className="hidden px-4 py-3.5 text-[#475569] dark:text-[#94A3B8] md:table-cell">
                      {l.ip || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right text-[#475569] dark:text-[#94A3B8] text-[11px] font-sans">
                      {formatDateTime(l.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] dark:border-[#252B3B] p-4 text-xs font-sans">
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
    </div>
  );
}
