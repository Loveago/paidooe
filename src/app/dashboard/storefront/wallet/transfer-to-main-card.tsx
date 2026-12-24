"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Loader2, Wallet } from "lucide-react";
import { useToast } from "@/components/toast";

export function TransferToMainCard({
  availablePesewas,
  mainBalanceGHS,
  disabled,
}: {
  availablePesewas: number;
  mainBalanceGHS: number;
  disabled: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const availableGHS = Math.max(0, availablePesewas / 100);
  const numericAmount = parseFloat(amount || "0");
  const isValid =
    Number.isFinite(numericAmount) && numericAmount > 0 && numericAmount <= availableGHS + 0.001;

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid || busy || disabled) return;
    setBusy(true);
    try {
      const res = await fetch("/api/storefront/wallet/transfer-to-main", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: numericAmount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data?.error || "Transfer failed. Please try again.", "error");
        return;
      }
      toast(
        `GHS ${Number(data.transferredGHS || numericAmount).toFixed(2)} transferred to your main wallet balance!`,
        "success"
      );
      setAmount("");
      if (typeof window !== "undefined") {
        if (typeof data.mainBalanceGHS === "number") {
          window.dispatchEvent(
            new CustomEvent("balance-update", { detail: { balance: data.mainBalanceGHS } })
          );
        } else {
          window.dispatchEvent(new Event("balance-update"));
        }
      }
      router.refresh();
    } catch {
      toast("Network error transferring funds. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleTransfer}
      className="space-y-4 rounded-3xl border border-emerald-500/25 bg-white dark:bg-[#0b1322] p-6 shadow-xl"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-[#162740] pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
            <ArrowRightLeft className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Transfer to Main Balance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Move funds instantly from your storefront payout balance to your main wallet (0% fee).
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#111c30] px-3 py-1 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200">
          <Wallet className="h-3.5 w-3.5 text-emerald-500" />
          <span>Main: GHS {mainBalanceGHS.toFixed(2)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Amount to Transfer (GHS)
            </label>
            <button
              type="button"
              disabled={disabled || busy || availableGHS <= 0}
              onClick={() => setAmount(availableGHS.toFixed(2))}
              className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-40 cursor-pointer"
            >
              Max: GHS {availableGHS.toFixed(2)}
            </button>
          </div>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={availableGHS > 0 ? availableGHS : undefined}
            placeholder="e.g. 25.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={disabled || busy || availableGHS <= 0}
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-[#1e3352] bg-slate-50 dark:bg-[#070f1d] px-3.5 text-sm font-mono text-slate-900 dark:text-white outline-none focus:border-emerald-500 disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={disabled || busy || !isValid}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Transferring…</span>
            </>
          ) : (
            <>
              <ArrowRightLeft className="h-4 w-4" />
              <span>Transfer to Main Balance</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
