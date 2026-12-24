"use client";

import * as React from "react";
import {
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
  Smartphone,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from "lucide-react";
import { MomoNameLookup } from "@/components/paystack/momo-name-lookup";

export interface SavedMomoAccount {
  id: string;
  phoneNumber: string;
  network: "MTN" | "TELECEL" | "AIRTELTIGO";
  accountName: string;
  isDefault: boolean;
  verifiedAt: string;
}

export interface SelectedMomoDetails {
  network: "MTN" | "TELECEL" | "AIRTELTIGO";
  phoneNumber: string;
  accountName: string;
}

const NETWORK_LABEL: Record<string, string> = {
  MTN: "MTN",
  TELECEL: "Telecel",
  AIRTELTIGO: "ATMoney",
};

export function SavedMomoPicker({
  disabled = false,
  onSelect,
}: {
  disabled?: boolean;
  onSelect: (details: SelectedMomoDetails | null) => void;
}) {
  const [accounts, setAccounts] = React.useState<SavedMomoAccount[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [showManageList, setShowManageList] = React.useState(false);
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Add-new-account flow state
  const [newNetwork, setNewNetwork] = React.useState<"MTN" | "TELECEL" | "AIRTELTIGO">("MTN");
  const [newPhone, setNewPhone] = React.useState("");
  const [resolvedName, setResolvedName] = React.useState<string | null>(null);
  const [otpSent, setOtpSent] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");
  const [setAsDefault, setSetAsDefault] = React.useState(true);
  const [sendingOtp, setSendingOtp] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const onSelectRef = React.useRef(onSelect);
  onSelectRef.current = onSelect;

  const syncSelection = React.useCallback(
    (list: SavedMomoAccount[], preferredId?: string | null) => {
      const pick =
        (preferredId ? list.find((a) => a.id === preferredId) : undefined) ||
        list.find((a) => a.isDefault) ||
        list[0] ||
        null;

      setSelectedId(pick?.id ?? null);
      onSelectRef.current(
        pick
          ? {
              network: pick.network,
              phoneNumber: pick.phoneNumber,
              accountName: pick.accountName,
            }
          : null
      );
    },
    []
  );

  React.useEffect(() => {
    let active = true;
    fetch("/api/wallet/momo-accounts")
      .then((r) => (r.ok ? r.json() : { accounts: [] }))
      .then((data) => {
        if (!active) return;
        const list: SavedMomoAccount[] = Array.isArray(data?.accounts) ? data.accounts : [];
        setAccounts(list);
        syncSelection(list);
        if (list.length === 0) {
          setShowAddForm(true);
        }
      })
      .catch(() => {
        if (active) setShowAddForm(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [syncSelection]);

  const activeAccount =
    accounts.find((a) => a.id === selectedId) ||
    accounts.find((a) => a.isDefault) ||
    accounts[0] ||
    null;

  const handleSetDefault = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/wallet/momo-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update default MoMo number.");
      const list: SavedMomoAccount[] = data.accounts || [];
      setAccounts(list);
      syncSelection(list, id);
      setFeedback({ kind: "ok", text: "Default MoMo number updated." });
    } catch (e) {
      setFeedback({
        kind: "err",
        text: e instanceof Error ? e.message : "Could not update default MoMo number.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (acc: SavedMomoAccount) => {
    if (!window.confirm(`Delete saved MoMo number ${acc.phoneNumber} (${acc.accountName})?`)) {
      return;
    }
    setBusyId(acc.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/wallet/momo-accounts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: acc.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not delete MoMo number.");
      const list: SavedMomoAccount[] = data.accounts || [];
      setAccounts(list);
      syncSelection(list);
      if (list.length === 0) setShowAddForm(true);
      setFeedback({ kind: "ok", text: `Removed ${acc.phoneNumber}.` });
    } catch (e) {
      setFeedback({
        kind: "err",
        text: e instanceof Error ? e.message : "Could not delete MoMo number.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendOtp = async () => {
    setFeedback(null);
    const digits = newPhone.replace(/\D/g, "").slice(0, 10);
    if (!/^0\d{9}$/.test(digits)) {
      setFeedback({ kind: "err", text: "Enter a valid 10-digit MoMo phone number." });
      return;
    }
    if (!resolvedName) {
      setFeedback({
        kind: "err",
        text: "Wait for Paystack to verify the MoMo account name first.",
      });
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch("/api/wallet/momo-accounts/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: digits }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send OTP code.");
      setOtpSent(true);
      setFeedback({ kind: "ok", text: data.message || `OTP sent to ${digits}.` });
    } catch (e) {
      setFeedback({
        kind: "err",
        text: e instanceof Error ? e.message : "Could not send OTP code.",
      });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyAndSave = async () => {
    setFeedback(null);
    const digits = newPhone.replace(/\D/g, "").slice(0, 10);
    if (!resolvedName) {
      setFeedback({ kind: "err", text: "Account name has not been verified yet." });
      return;
    }
    if (otpCode.replace(/\D/g, "").length !== 6) {
      setFeedback({ kind: "err", text: "Enter the 6-digit OTP code sent to your phone." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/wallet/momo-accounts/verify-save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: digits,
          network: newNetwork,
          accountName: resolvedName,
          code: otpCode.replace(/\D/g, ""),
          setAsDefault,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not verify and save MoMo number.");
      const list: SavedMomoAccount[] = data.accounts || [];
      setAccounts(list);
      syncSelection(list, data.account?.id);
      setShowAddForm(false);
      setShowManageList(false);
      setNewPhone("");
      setResolvedName(null);
      setOtpSent(false);
      setOtpCode("");
      setFeedback({ kind: "ok", text: "MoMo number verified and saved!" });
    } catch (e) {
      setFeedback({
        kind: "err",
        text: e instanceof Error ? e.message : "Could not verify and save MoMo number.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading saved MoMo numbers…</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            feedback.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          }`}
        >
          {feedback.kind === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Selected / Default Saved Account Summary */}
      {activeAccount && !showAddForm && (
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-300/70 bg-white dark:border-emerald-500/40 dark:bg-slate-900 p-3.5 shadow-sm">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {activeAccount.phoneNumber} - {activeAccount.accountName} -{" "}
                  {NETWORK_LABEL[activeAccount.network] ?? activeAccount.network}
                  {activeAccount.isDefault ? " - Default momo number" : ""}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> OTP Verified
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowManageList((v) => !v)}
              className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
            >
              <span>Change default momo number</span>
              {showManageList ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setShowAddForm(true);
                setShowManageList(false);
                setSetAsDefault(false);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition cursor-pointer disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add an extra momo number</span>
            </button>
          </div>
        </div>
      )}

      {/* Expanded Manage / Switch / Delete Saved Accounts List */}
      {showManageList && accounts.length > 0 && !showAddForm && (
        <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Saved MoMo Numbers ({accounts.length})
          </p>
          <div className="space-y-2">
            {accounts.map((acc) => {
              const isBusy = busyId === acc.id;
              return (
                <div
                  key={acc.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                    acc.isDefault
                      ? "border-emerald-400 bg-emerald-50/50 dark:border-emerald-500/40 dark:bg-emerald-500/10"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled || isBusy}
                    onClick={() => handleSetDefault(acc.id)}
                    className="flex-1 text-left font-mono font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    <span>
                      {acc.phoneNumber} - {acc.accountName} -{" "}
                      {NETWORK_LABEL[acc.network] ?? acc.network}
                    </span>
                    {acc.isDefault && (
                      <span className="ml-2 inline-flex rounded-full bg-emerald-600 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                        Default
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!acc.isDefault && (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => handleSetDefault(acc.id)}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? "Saving…" : "Set default"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      onClick={() => handleDelete(acc)}
                      aria-label={`Delete ${acc.phoneNumber}`}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add New MoMo Number Flow (Paystack name lookup + SMS OTP + Save + Set Default) */}
      {showAddForm && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              {accounts.length > 0 ? "Add an Extra MoMo Number" : "Verify & Save Your MoMo Number"}
            </p>
            {accounts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setOtpSent(false);
                  setOtpCode("");
                  setFeedback(null);
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Mobile Money Carrier
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: "MTN" as const, label: "MTN MoMo", color: "border-amber-400 bg-amber-400/10 text-amber-900 dark:text-amber-200" },
                { id: "TELECEL" as const, label: "Telecel Cash", color: "border-rose-400 bg-rose-400/10 text-rose-900 dark:text-rose-200" },
                { id: "AIRTELTIGO" as const, label: "ATMoney", color: "border-indigo-400 bg-indigo-400/10 text-blue-900 dark:text-blue-200" },
              ].map((net) => (
                <button
                  key={net.id}
                  type="button"
                  disabled={disabled || otpSent}
                  onClick={() => {
                    setNewNetwork(net.id);
                    setResolvedName(null);
                  }}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border text-center transition-all cursor-pointer disabled:opacity-60 ${
                    newNetwork === net.id
                      ? `${net.color} ring-2 ring-emerald-500/30`
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {net.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              MoMo Phone Number
            </label>
            <input
              type="tel"
              inputMode="tel"
              maxLength={10}
              disabled={disabled || otpSent}
              placeholder="0542803236"
              value={newPhone}
              onChange={(e) => {
                setNewPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                setResolvedName(null);
              }}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 font-mono text-sm font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            />
            <MomoNameLookup
              phone={newPhone}
              network={newNetwork}
              onResolved={setResolvedName}
            />
          </div>

          {!otpSent ? (
            <button
              type="button"
              disabled={disabled || sendingOtp || !resolvedName || newPhone.length !== 10}
              onClick={handleSendOtp}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40 transition cursor-pointer"
            >
              {sendingOtp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Send OTP to Confirm &amp; Save Number</span>
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900 p-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Enter 6-Digit SMS OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-center font-mono text-base font-bold tracking-[0.35em] text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setAsDefault}
                  onChange={(e) => setSetAsDefault(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Set as default momo number</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || otpCode.length !== 6}
                  onClick={handleVerifyAndSave}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40 transition cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Confirm &amp; Save</span>
                </button>
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode("");
                  }}
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Change
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
