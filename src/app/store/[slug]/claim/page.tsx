"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { Gift, Phone, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from "lucide-react";

export default function StoreFreeClaimPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || "");

  const [code, setCode] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    message: string;
    gbAmount: number;
    phoneNumber: string;
    orderId: number;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/store/${encodeURIComponent(slug)}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, phoneNumber }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not claim code. Please check your details.");
        return;
      }
      setSuccess({
        message: json.message,
        gbAmount: json.gbAmount,
        phoneNumber: json.phoneNumber,
        orderId: json.orderId,
      });
      setCode("");
      setPhoneNumber("");
    } catch {
      setError("Network error while claiming code. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 space-y-5">
      <div className="rounded-3xl border border-slate-200 dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-6 shadow-sm space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Gift className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Free Data Claim
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Won a Spin &amp; Win code on this store? Enter your code and MTN number below to receive your free data bundle instantly.
          </p>
        </div>

        {success && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-200 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Claimed {success.gbAmount} GB MTN!</span>
            </div>
            <p>{success.message}</p>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-700/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Claim Code
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. FREE-G4ZA45U2"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#090B10] dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              MTN Phone Number
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="numeric"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value.replace(/[^0-9+]/g, ""))}
                placeholder="0241234567"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 font-mono text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#090B10] dark:text-white"
              />
            </div>
            <p className="mt-1 text-[10px] text-slate-500">
              Free Claim codes work strictly on <strong>MTN</strong> numbers only.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs sm:text-sm font-black text-white shadow-sm disabled:opacity-50 cursor-pointer transition"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Claiming...
              </>
            ) : (
              <>
                <Gift className="h-4 w-4" />
                Claim Free MTN Data
              </>
            )}
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400 pt-1">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Single-use verified reward · Instant dispatch</span>
        </div>
      </div>
    </div>
  );
}
