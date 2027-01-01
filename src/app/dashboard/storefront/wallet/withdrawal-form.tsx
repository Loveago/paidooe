"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock, ArrowDownToLine, Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import { SavedMomoPicker } from "@/components/wallet/saved-momo-picker";
import { useToast } from "@/components/toast";

export interface PendingWithdrawalInfo {
  amountGHS: number;
  feeGHS: number;
  netAmountGHS: number;
  network: string;
  momoNumber: string;
  accountName: string;
  reference: string;
  requestedAt: string;
}

export function WithdrawalForm({
  available,
  pending,
  pendingDetails,
  disabled,
  feeType = "PERCENT",
  feePercent = 0,
  feeFixedGHS = 0,
  minWithdrawalGHS = 50,
  maxWithdrawalGHS = 10000,
  minWithdrawalPercent = 0,
  minWithdrawalBypassed = false,
  balanceTierFeeEnabled = false,
  withdrawalsEnabled = true,
}: {
  available: number; // pesewas
  pending: boolean;
  pendingDetails?: PendingWithdrawalInfo | null;
  disabled: boolean;
  feeType?: "PERCENT" | "FIXED";
  feePercent?: number;
  feeFixedGHS?: number;
  minWithdrawalGHS?: number;
  maxWithdrawalGHS?: number;
  minWithdrawalPercent?: number;
  minWithdrawalBypassed?: boolean;
  balanceTierFeeEnabled?: boolean;
  withdrawalsEnabled?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const availableGHS = Math.max(0, available / 100);
  const maxAllowedGHS = Math.round(Math.max(0, Math.min(availableGHS, maxWithdrawalGHS)) * 100) / 100;
  const pct =
    !minWithdrawalBypassed && minWithdrawalPercent > 0
      ? Math.min(100, minWithdrawalPercent)
      : 0;
  const compulsoryPercentMinGHS = pct > 0 ? Math.round(availableGHS * (pct / 100) * 100) / 100 : 0;
  const rawMinGHS = minWithdrawalBypassed ? 1 : Math.max(minWithdrawalGHS, compulsoryPercentMinGHS);
  const effectiveMinGHS =
    pct > 0 && maxAllowedGHS > 0 && rawMinGHS > maxAllowedGHS
      ? maxAllowedGHS
      : Math.round(rawMinGHS * 100) / 100;
  const appliedByPercent = !minWithdrawalBypassed && pct > 0 && compulsoryPercentMinGHS > minWithdrawalGHS;

  const [amount, setAmount] = React.useState(() =>
    pct > 0 && effectiveMinGHS > 0 && availableGHS >= minWithdrawalGHS
      ? effectiveMinGHS.toFixed(2)
      : ""
  );

  React.useEffect(() => {
    if (pct > 0 && effectiveMinGHS > 0 && availableGHS >= minWithdrawalGHS) {
      setAmount((prev) => {
        const cur = parseFloat(prev || "0");
        if (!prev || !Number.isFinite(cur) || cur < effectiveMinGHS) {
          return effectiveMinGHS.toFixed(2);
        }
        return prev;
      });
    }
  }, [pct, effectiveMinGHS, availableGHS, minWithdrawalGHS]);
  const [network, setNetwork] = React.useState("MTN");
  const [momoNumber, setMomoNumber] = React.useState("");
  const [accountName, setAccountName] = React.useState("");
  const [msg, setMsgState] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const setMsg = React.useCallback(
    (next: { kind: "ok" | "err"; text: string } | null) => {
      setMsgState(next);
      if (next) toast(next.text, next.kind === "ok" ? "success" : "error");
    },
    [toast]
  );
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const reqAmount = parseFloat(amount || "0");
    if (!Number.isFinite(reqAmount) || reqAmount < effectiveMinGHS) {
      setMsg({
        kind: "err",
        text: appliedByPercent
          ? `Minimum MoMo withdrawal is GHS ${effectiveMinGHS.toFixed(2)} (${pct}% of your GHS ${availableGHS.toFixed(2)} available balance).`
          : `Minimum MoMo withdrawal is GHS ${effectiveMinGHS.toFixed(2)}.`,
      });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: reqAmount, network, momoNumber, accountName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Withdrawal request failed");
      setMsg({ kind: "ok", text: "Withdrawal requested successfully — queued for administrative MoMo settlement." });
      setAmount("");
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Withdrawal request failed" });
    } finally {
      setBusy(false);
    }
  }

  const isFormLocked = pending || disabled || !withdrawalsEnabled;
  const numericAmount = parseFloat(amount || "0");
  const balancePct =
    Number.isFinite(numericAmount) && availableGHS > 0
      ? Math.round((numericAmount / availableGHS) * 10000) / 100
      : 0;
  const excessPct =
    Number.isFinite(numericAmount) && minWithdrawalGHS > 0 && numericAmount > minWithdrawalGHS
      ? ((numericAmount - minWithdrawalGHS) / minWithdrawalGHS) * 100
      : 0;
  const tieredFeePct =
    excessPct >= 100 ? 5 : excessPct >= 80 ? 3 : excessPct >= 50 ? 2 : excessPct >= 30 ? 1 : null;
  const balanceTierPct =
    balancePct >= 100
      ? 5
      : balancePct >= 80
        ? 3
        : balancePct >= 50
          ? 2
          : balancePct >= 30
            ? 1
            : null;
  const balanceTierLabelPct =
    balancePct >= 100 ? 100 : balancePct >= 80 ? 80 : balancePct >= 50 ? 50 : 30;
  const feeAmount =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? balanceTierFeeEnabled
        ? balanceTierPct === null
          ? 1
          : Math.round(numericAmount * (balanceTierPct / 100) * 100) / 100
        : tieredFeePct !== null
          ? Math.round(numericAmount * (tieredFeePct / 100) * 100) / 100
          : feeType === "FIXED"
            ? Math.round(Math.max(0, feeFixedGHS) * 100) / 100
            : Math.round(numericAmount * (feePercent / 100) * 100) / 100
      : 0;
  const feeLabel = balanceTierFeeEnabled
    ? balanceTierPct === null
      ? "GHS 1.00 flat (<30% of balance)"
      : `${balanceTierPct}% (${balancePct.toFixed(1)}% of balance · ${balanceTierLabelPct}%+)`
    : tieredFeePct !== null
      ? `${tieredFeePct}% (excess tier)`
      : feeType === "FIXED"
        ? feeFixedGHS === 0
          ? "No fee"
          : `GHS ${feeFixedGHS.toFixed(2)} flat`
        : feePercent === 0
          ? "0% (No fee)"
          : `${feePercent}%`;
  const netPayout =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? Math.max(0, Math.round((numericAmount - feeAmount) * 100) / 100)
      : 0;

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#162740] pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-indigo-600/25 dark:border-indigo-500/30 bg-indigo-600/10 dark:bg-indigo-500/15 p-2 text-indigo-600 dark:text-indigo-400">
            <ArrowDownToLine className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">Request MoMo Payout</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Withdraw cleared reseller margins directly to your registered Mobile Money wallet.</p>
          </div>
        </div>
        {pending && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Lock className="h-3 w-3" /> Payout Pending
          </span>
        )}
      </div>

      {msg && (
        <div
          className={`rounded-2xl border p-4 text-xs font-bold ${
            msg.kind === "ok"
              ? "border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/10 dark:bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E]"
              : "border-red-500/30 bg-red-500/10 text-red-500 dark:text-red-400"
          }`}
        >
          {msg.text}
        </div>
      )}

      {pending && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
              <Lock className="h-4 w-4" />
            </span>
            <div className="space-y-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-200">
                Payout Pipeline Locked — Active Request In Progress
              </h3>
              <p className="text-xs text-amber-900/90 dark:text-amber-300/90 leading-relaxed font-sans">
                You currently have an active withdrawal awaiting administrative review and automated carrier disbursement
                {pendingDetails ? (
                  <>
                    : <strong className="text-slate-900 dark:text-white font-mono">GHS {pendingDetails.amountGHS.toFixed(2)}</strong> (Net payout: <strong className="text-[#15803D] dark:text-[#22C55E] font-mono">GHS {pendingDetails.netAmountGHS.toFixed(2)}</strong>) to {pendingDetails.network} {pendingDetails.momoNumber} ({pendingDetails.reference}).
                  </>
                ) : (
                  "."
                )}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400/80 font-mono">
                Subsequent requests remain locked until the current settlement queue clears.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <div className="max-w-sm">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Amount (GHS)
            </label>
            <span className="text-[11px] font-mono text-slate-500">
              Available: GHS {availableGHS.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.01"
              min={effectiveMinGHS > 0 ? effectiveMinGHS : 1}
              max={maxAllowedGHS > 0 ? maxAllowedGHS : undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={effectiveMinGHS.toFixed(2)}
              disabled={isFormLocked}
              required
              className="h-10 flex-1 rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] px-3 font-mono text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:border-indigo-600 dark:focus:border-indigo-500 focus:outline-none disabled:opacity-40"
            />
            <button
              type="button"
              disabled={isFormLocked || maxAllowedGHS <= 0}
              onClick={() => setAmount(maxAllowedGHS.toFixed(2))}
              className="h-10 shrink-0 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-black uppercase tracking-wider text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 disabled:opacity-40 transition cursor-pointer"
            >
              MAX
            </button>
          </div>
          {appliedByPercent && (
            <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Compulsory {pct}% rule: enter between GHS {effectiveMinGHS.toFixed(2)} and GHS {maxAllowedGHS.toFixed(2)}.
            </p>
          )}
        </div>

        <SavedMomoPicker
          disabled={isFormLocked}
          onSelect={(details) => {
            if (details) {
              setNetwork(details.network);
              setMomoNumber(details.phoneNumber);
              setAccountName(details.accountName);
            } else {
              setMomoNumber("");
              setAccountName("");
            }
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="space-y-1 text-[11px] font-mono text-slate-500">
          {!withdrawalsEnabled ? (
            <p className="text-rose-600 dark:text-rose-400 font-semibold">
              Withdrawals are currently disabled by the administrator.
            </p>
          ) : (
            <>
              <p>
                Min: GHS {effectiveMinGHS.toFixed(2)}
                {appliedByPercent ? ` (${pct}% compulsory)` : ""} · Max: GHS {maxWithdrawalGHS.toFixed(2)} · Processing fee: {feeLabel}
              </p>
              {numericAmount > 0 && (
                <p
                  className={
                    balanceTierFeeEnabled
                      ? balancePct > 30
                        ? "text-amber-700 dark:text-amber-300 font-bold"
                        : "text-slate-700 dark:text-slate-300 font-semibold"
                      : tieredFeePct !== null
                        ? tieredFeePct >= 2
                          ? "text-red-600 dark:text-red-400 font-bold"
                          : "text-amber-700 dark:text-amber-300 font-bold"
                        : "text-slate-700 dark:text-slate-300 font-semibold"
                  }
                >
                  Fee ({feeLabel}): GHS {feeAmount.toFixed(2)} · Net payout: GHS {netPayout.toFixed(2)}
                </p>
              )}
            </>
          )}
        </div>

        <button
          type="submit"
          disabled={isFormLocked || busy || !momoNumber || !accountName}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:opacity-40 transition cursor-pointer"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Submit Payout Order</span>
        </button>
      </div>
    </form>
  );
}
