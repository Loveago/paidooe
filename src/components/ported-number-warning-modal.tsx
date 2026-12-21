"use client";

import * as React from "react";
import { AlertTriangle, X } from "lucide-react";

interface PortedNumberWarningModalProps {
  open: boolean;
  phoneNumber: string;
  detectedNetwork: string;
  selectedNetwork: string;
  onCancel: () => void;
  onConfirmPorted: () => void;
}

export function PortedNumberWarningModal({
  open,
  phoneNumber,
  detectedNetwork,
  selectedNetwork,
  onCancel,
  onConfirmPorted,
}: PortedNumberWarningModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ported-warning-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="ported-warning-title"
                className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Is this number ported?
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Network prefix mismatch detected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close warning"
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5 leading-relaxed">
          <p>
            <strong className="font-mono">{phoneNumber}</strong> looks like{" "}
            <strong>{detectedNetwork}</strong>, but you selected a{" "}
            <strong>{selectedNetwork}</strong> data bundle.
          </p>
          <p>
            <strong>Warning:</strong> If this number is <strong>not ported</strong> to{" "}
            <strong>{selectedNetwork}</strong>, the order will not go through and{" "}
            <strong>there will be no refund</strong>.
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#1A1F2C] px-4 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F8FAFC] dark:hover:bg-[#252B3B] transition-colors cursor-pointer"
          >
            No, Go Back
          </button>
          <button
            type="button"
            onClick={onConfirmPorted}
            className="h-10 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Yes, It&apos;s Ported — Proceed
          </button>
        </div>
      </div>
    </div>
  );
}
