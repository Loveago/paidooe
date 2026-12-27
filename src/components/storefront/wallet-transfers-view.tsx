"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
} from "lucide-react";
import { fromPesewas } from "@/lib/storefront-utils";

export interface MainWalletTransferItem {
  id: string;
  reference: string;
  amount: number; // positive pesewas
  balanceBefore: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
  ownerName?: string | null;
  ownerEmail?: string | null;
  storefrontSlug?: string | null;
}

export function WalletTransfersView({
  transfers,
  total,
  totalAmountPesewas,
  page = 1,
  pageSize = 10,
  adminMode = false,
  defaultExpanded = false,
}: {
  transfers: MainWalletTransferItem[];
  total: number;
  totalAmountPesewas?: number;
  page?: number;
  pageSize?: number;
  adminMode?: boolean;
  defaultExpanded?: boolean;
}) {
  const router = useRouter();
  const totalPages = Math.ceil(total / pageSize) || 1;
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState(defaultExpanded);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function goToPage(p: number) {
    const next = Math.max(1, Math.min(totalPages, p));
    const url = new URL(window.location.href);
    url.searchParams.set("trPage", String(next));
    router.push(url.pathname + url.search);
  }

  if (total === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Transferred to Main Wallet (0)
          </h2>
        </div>
        <div className="rounded-3xl border border-dashed border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-10 text-center text-xs text-slate-500 shadow-xl">
          <ArrowLeftRight className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-600 mb-2" />
          No transfers to main wallet recorded yet.
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] shadow-xl">
      {/* Collapsible Accordion Header */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-[#0e192d]/50 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Transferred to Main Wallet ({total})
              </h2>
              {typeof totalAmountPesewas === "number" && (
                <span className="inline-flex items-center rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-700 dark:text-violet-300">
                  Total GHS {fromPesewas(totalAmountPesewas).toFixed(2)}
                </span>
              )}
              <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-[#162740] bg-slate-100 dark:bg-[#070d18] px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Read-only
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {expanded
                ? "Instant zero-fee transfers from storefront balance to main wallet"
                : "Tap to view storefront-to-main wallet transfer history"}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          {expanded ? (
            <>
              Hide <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Show <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-slate-200 dark:border-[#162740]">
          {/* Mobile Horizontal Carousel View (sm:hidden) */}
          <div className="sm:hidden p-4 space-y-2">
            {transfers.length > 1 && (
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                ← Swipe left / right →
              </p>
            )}
            <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory">
              {transfers.map((tr) => (
                <div
                  key={tr.id}
                  className="w-[86%] shrink-0 snap-start rounded-2xl border border-slate-200 dark:border-[#162740] bg-slate-50/40 dark:bg-[#070d18]/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-black text-violet-600 dark:text-violet-400 min-w-0">
                      <span className="truncate">{tr.reference}</span>
                      <button
                        type="button"
                        onClick={() => copy(tr.reference, tr.id)}
                        className="shrink-0 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        {copiedId === tr.id ? (
                          <Check className="h-3 w-3 text-[#15803D] dark:text-[#22C55E]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-violet-700 dark:text-violet-300">
                      TRANSFER
                    </span>
                  </div>

                  {adminMode && (tr.ownerName || tr.storefrontSlug) && (
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-white">{tr.ownerName || "—"}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr.storefrontSlug ? `/store/${tr.storefrontSlug}` : tr.ownerEmail || ""}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#070d18] p-3 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Amount Transferred:</span>
                      <span className="font-mono font-bold text-violet-600 dark:text-violet-400">
                        GHS {fromPesewas(tr.amount).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>Storefront Balance After:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        GHS {fromPesewas(tr.balanceAfter).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 dark:border-[#162740]/60 pt-1.5">
                      <span className="text-slate-500 dark:text-slate-400">Destination:</span>
                      <span className="font-bold text-[#15803D] dark:text-[#22C55E]">Main Wallet (0 fee)</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-right">
                    {new Date(tr.createdAt).toLocaleString("en-GB", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Table View */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18]/50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3.5">Reference Code</th>
                  {adminMode && <th className="px-5 py-3.5">Reseller</th>}
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Balance Before</th>
                  <th className="px-5 py-3.5">Balance After</th>
                  <th className="px-5 py-3.5">Destination</th>
                  <th className="px-5 py-3.5 text-right">Transferred At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#162740]/60 font-mono">
                {transfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50 dark:hover:bg-[#0e192d]/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5 font-black text-violet-600 dark:text-violet-400">
                        <span>{tr.reference}</span>
                        <button
                          type="button"
                          onClick={() => copy(tr.reference, tr.id)}
                          className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                          {copiedId === tr.id ? (
                            <Check className="h-3 w-3 text-[#15803D] dark:text-[#22C55E]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    {adminMode && (
                      <td className="px-5 py-3.5 font-sans">
                        <p className="font-bold text-slate-900 dark:text-white">{tr.ownerName || "—"}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {tr.storefrontSlug ? `/store/${tr.storefrontSlug}` : tr.ownerEmail || ""}
                        </p>
                      </td>
                    )}
                    <td className="px-5 py-3.5 font-bold text-violet-600 dark:text-violet-400 text-sm">
                      GHS {fromPesewas(tr.amount).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                      GHS {fromPesewas(tr.balanceBefore).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-900 dark:text-white font-bold">
                      GHS {fromPesewas(tr.balanceAfter).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 font-sans">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-violet-700 dark:text-violet-300">
                        Main Wallet · 0 Fee
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-sans text-slate-500 dark:text-slate-400 text-[11px]">
                      {new Date(tr.createdAt).toLocaleString("en-GB", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          {!adminMode && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-[#162740] p-4 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Page <strong className="text-slate-900 dark:text-white">{page}</strong> of{" "}
                <strong className="text-slate-900 dark:text-white">{totalPages}</strong> ({total} transfers)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                  className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-slate-100 dark:bg-[#1A1F2C] px-3.5 py-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-600/40 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                  className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-slate-100 dark:bg-[#1A1F2C] px-3.5 py-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-600/40 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
