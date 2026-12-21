"use client";

import * as React from "react";
import { CheckCircle2, Loader2, UserCheck, AlertCircle } from "lucide-react";

interface MomoNameLookupProps {
  phone: string;
  network?: string;
  onResolved?: (name: string | null) => void;
}

function normalizeLocal(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length === 12) {
    return "0" + digits.slice(3);
  }
  return digits.slice(0, 10);
}

/**
 * Automatically verifies and displays the registered Ghana MoMo account name
 * via Paystack's /bank/resolve endpoint as soon as a 10-digit number is entered.
 */
export function MomoNameLookup({ phone, network, onResolved }: MomoNameLookupProps) {
  const [status, setStatus] = React.useState<"idle" | "loading" | "verified" | "error">("idle");
  const [accountName, setAccountName] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const normalized = normalizeLocal(phone);
  const isComplete = /^0\d{9}$/.test(normalized);

  React.useEffect(() => {
    if (!isComplete) {
      setStatus("idle");
      setAccountName(null);
      setErrorMsg(null);
      onResolved?.(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setStatus("loading");
      setErrorMsg(null);
      try {
        const res = await fetch("/api/paystack/resolve-momo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phoneNumber: normalized, network }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok || !data?.accountName) {
          setStatus("error");
          setAccountName(null);
          setErrorMsg(data?.error || "Could not verify account name.");
          onResolved?.(null);
          return;
        }

        setStatus("verified");
        setAccountName(String(data.accountName));
        onResolved?.(String(data.accountName));
      } catch {
        if (cancelled) return;
        setStatus("error");
        setAccountName(null);
        setErrorMsg("Unable to verify account name right now.");
        onResolved?.(null);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalized, network, isComplete]);

  if (status === "idle") return null;

  if (status === "loading") {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[#4F46E5]/20 bg-[#4F46E5]/5 px-3 py-2 text-xs text-[#4F46E5] dark:border-[#6366F1]/30 dark:bg-[#6366F1]/10 dark:text-[#818CF8]">
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span>Verifying account name via Paystack…</span>
      </div>
    );
  }

  if (status === "verified" && accountName) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        <UserCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80 block">
            Verified Account Name
          </span>
          <span className="font-bold truncate block">{accountName}</span>
        </div>
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{errorMsg || "Account name could not be verified automatically."}</span>
    </div>
  );
}
