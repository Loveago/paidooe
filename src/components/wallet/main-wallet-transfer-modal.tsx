"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Loader2, ShieldCheck, Store, X } from "lucide-react";
import { useToast } from "@/components/toast";
import { MomoNameLookup } from "@/components/paystack/momo-name-lookup";

interface TransferState {
  enabled: boolean;
  balanceGHS: number;
  hasStorefront: boolean;
  storefrontName: string | null;
}

export function MainWalletTransferButton() {
  const router = useRouter();
  const { toast } = useToast();
  const [info, setInfo] = useState<TransferState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // MoMo OTP flow (for users without a storefront)
  const [network, setNetwork] = useState("MTN");
  const [momoNumber, setMomoNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/wallet/transfer-main", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setInfo(json);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (!info?.enabled) return null;

  const refreshInfo = async () => {
    try {
      const res = await fetch("/api/wallet/transfer-main", { cache: "no-store" });
      if (res.ok) setInfo(await res.json());
    } catch {}
  };

  const handleStoreTransfer = async () => {
    if (info.balanceGHS <= 0) {
      toast("Your main wallet balance is GHS 0.00.", "error");
      return;
    }
    const ok = window.confirm(
      `Transfer your full main wallet balance (GHS ${info.balanceGHS.toFixed(2)}) to your Storefront Wallet (${info.storefrontName})?`
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res = await fetch("/api/wallet/transfer-main", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "transfer_to_store" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Transfer failed.", "error");
        return;
      }
      toast(json.message || "Funds transferred to your Storefront Wallet!", "success");
      setOpen(false);
      await refreshInfo();
      router.push("/dashboard/storefront/wallet");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!momoNumber.trim() || !accountName.trim()) {
      toast("Enter your MoMo number and account name.", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/wallet/transfer-main", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_otp", momoNumber }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not send OTP.", "error");
        return;
      }
      setOtpSent(true);
      toast(json.message || "OTP sent!", "success");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      toast("Enter the 6-digit OTP code.", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/wallet/transfer-main", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_momo",
          network,
          momoNumber,
          accountName,
          otp: otpCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Verification failed.", "error");
        return;
      }
      toast(json.message || "Payout request sent to Admin!", "success");
      setOpen(false);
      setOtpSent(false);
      setOtpCode("");
      await refreshInfo();
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void refreshInfo();
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0 transition-colors cursor-pointer"
      >
        <ArrowRightLeft className="h-3.5 w-3.5" />
        <span>Transfer</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={() => !busy && setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Transfer Main Wallet Funds
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Available: <strong className="font-mono text-emerald-600 dark:text-emerald-400">GHS {info.balanceGHS.toFixed(2)}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {info.hasStorefront ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <Store className="h-4 w-4 text-emerald-600" />
                      Transfer to Storefront Wallet
                    </p>
                    <p className="leading-relaxed opacity-90">
                      Your full main wallet balance (<strong>GHS {info.balanceGHS.toFixed(2)}</strong>) will be moved to <strong>{info.storefrontName}</strong>&apos;s Storefront Wallet. From there, you can withdraw directly to Mobile Money.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || info.balanceGHS <= 0}
                    onClick={handleStoreTransfer}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
                    Transfer GHS {info.balanceGHS.toFixed(2)} to Storefront Wallet
                  </button>
                </div>
              ) : !otpSent ? (
                <form onSubmit={handleSendOtp} className="space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enter your Mobile Money details. We&apos;ll send an SMS OTP to verify before forwarding your <strong>GHS {info.balanceGHS.toFixed(2)}</strong> payout request to the admin.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Network
                    </label>
                    <select
                      value={network}
                      onChange={(e) => setNetwork(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="MTN">MTN Mobile Money</option>
                      <option value="TELECEL">Telecel Cash</option>
                      <option value="AIRTELTIGO">AirtelTigo Money</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      MoMo Number
                    </label>
                    <input
                      type="tel"
                      value={momoNumber}
                      onChange={(e) => setMomoNumber(e.target.value)}
                      placeholder="0241234567"
                      required
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <div className="mt-1.5">
                      <MomoNameLookup
                        phone={momoNumber}
                        network={network}
                        onResolved={(resolved) => {
                          if (resolved) setAccountName(resolved);
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Registered Account Name
                    </label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Full name on MoMo account"
                      required
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || info.balanceGHS <= 0}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Send OTP to Verify
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyAndSubmit} className="space-y-3">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs text-indigo-900 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-200">
                    Enter the 6-digit OTP sent to <strong>{momoNumber}</strong> to confirm payout of <strong>GHS {info.balanceGHS.toFixed(2)}</strong> ({network} · {accountName}).
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit OTP code"
                    required
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-lg font-mono font-bold tracking-widest dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode("");
                      }}
                      className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={busy || otpCode.length !== 6}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      Verify &amp; Send to Admin
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
