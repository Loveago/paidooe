"use client";

import * as React from "react";

export type RecipientVerificationStatus = "verified" | "unverified" | "unknown" | null;

export interface RecipientVerificationState {
  checking: boolean;
  verificationEnabled: boolean;
  allowUnverifiedSmallGb: boolean;
  maxGb: number;
  status: RecipientVerificationStatus;
  /** True when unverified or unknown AND selected GB exceeds allowed maxGb (or small GB disabled). */
  blockedByLimit: boolean;
  borderClass: string;
  message: string | null;
}

/**
 * Checks a single MTN recipient number against our DB as soon as the 10th digit is entered.
 * Returns blinking border classes:
 *  - Green: verified (can buy any bundle size)
 *  - Yellow: unverified (allowed within maxGb)
 *  - Grey: unknown (allowed within maxGb)
 *  - Red: unverified or unknown exceeding maxGb
 */
export function useRecipientMtnCheck(
  phone: string,
  network: string | undefined,
  gbAmount: number | undefined
): RecipientVerificationState {
  const [checking, setChecking] = React.useState(false);
  const [verificationEnabled, setVerificationEnabled] = React.useState(false);
  const [allowUnverifiedSmallGb, setAllowUnverifiedSmallGb] = React.useState(true);
  const [maxGb, setMaxGb] = React.useState(2);
  const [status, setStatus] = React.useState<RecipientVerificationStatus>(null);

  const digits = phone.replace(/\D/g, "");
  const isMtn = (network || "").toUpperCase().includes("MTN");
  const isReady = isMtn && digits.length === 10 && digits.startsWith("0");

  React.useEffect(() => {
    if (!isReady) {
      setStatus(null);
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);

    fetch("/api/mtn-verification/check-recipient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: digits }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const enabled = Boolean(data.verificationEnabled);
        setVerificationEnabled(enabled);
        setAllowUnverifiedSmallGb(data.allowUnverifiedSmallGb !== false);
        setMaxGb(Number(data.allowUnverifiedMaxGb) || 2);
        if (!enabled) {
          setStatus(null);
        } else if (
          data.status === "verified" ||
          data.status === "unverified" ||
          data.status === "unknown"
        ) {
          setStatus(data.status);
        } else {
          setStatus("unknown");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [digits, isReady]);

  const blockedByLimit = Boolean(
    verificationEnabled &&
      status &&
      status !== "verified" &&
      gbAmount != null &&
      (!allowUnverifiedSmallGb || gbAmount > maxGb)
  );

  let borderClass = "";
  let message: string | null = null;

  if (verificationEnabled && status) {
    if (blockedByLimit) {
      borderClass =
        "!border-rose-500 ring-2 ring-rose-500/40 animate-pulse focus:!border-rose-500";
      message = allowUnverifiedSmallGb
        ? `Unknown verification or unverified numbers cannot buy more than ${maxGb}GB`
        : "Unknown verification or unverified numbers must be verified before purchasing.";
    } else if (status === "verified") {
      borderClass =
        "!border-emerald-500 ring-2 ring-emerald-500/40 animate-pulse focus:!border-emerald-500";
    } else if (status === "unverified") {
      borderClass =
        "!border-amber-400 ring-2 ring-amber-400/40 animate-pulse focus:!border-amber-400";
    } else if (status === "unknown") {
      borderClass =
        "!border-slate-400 ring-2 ring-slate-400/40 animate-pulse focus:!border-slate-400";
    }
  }

  return {
    checking,
    verificationEnabled,
    allowUnverifiedSmallGb,
    maxGb,
    status,
    blockedByLimit,
    borderClass,
    message,
  };
}
