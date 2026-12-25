"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Store, Sparkles } from "lucide-react";

export function StoreApplyForm({
  rejected,
  rejectionNote,
  previousName,
  previousPhone,
  previousWhatsappGroupLink,
  previousDescription,
}: {
  rejected: boolean;
  rejectionNote: string | null;
  previousName: string;
  previousPhone?: string;
  previousWhatsappGroupLink?: string;
  previousDescription: string;
}) {
  const router = useRouter();
  const [storeName, setStoreName] = React.useState(rejected ? "" : previousName);
  const [contactNumber, setContactNumber] = React.useState(rejected ? "" : (previousPhone ?? ""));
  const [whatsappGroupLink, setWhatsappGroupLink] = React.useState(
    rejected ? "" : (previousWhatsappGroupLink ?? "")
  );
  const [description, setDescription] = React.useState(previousDescription);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const [autoApproved, setAutoApproved] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const cleanLink = whatsappGroupLink.trim();
      const normalizedLink = cleanLink.startsWith("http://") || cleanLink.startsWith("https://")
        ? cleanLink
        : `https://${cleanLink}`;

      const res = await fetch("/api/storefront/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: storeName.trim(),
          contactNumber: contactNumber.trim(),
          whatsappGroupLink: normalizedLink,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not submit your application");
      const wasAutoApproved = Boolean(data.autoApproved || data.storefront?.status === "ENABLED");
      setAutoApproved(wasAutoApproved);
      setDone(true);
      router.refresh();
      setTimeout(
        () => router.push(wasAutoApproved ? "/dashboard/storefront" : "/dashboard/storefront/pending"),
        1200
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your application");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "h-11 w-full rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] px-3.5 font-mono text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:border-indigo-600 dark:focus:border-indigo-500 focus:outline-none";

  if (done) {
    return (
      <div className="mt-6 rounded-xl border border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/10 dark:bg-[#22C55E]/15 p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#15803D] dark:text-[#22C55E]" />
        <p className="mt-3 text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
          {autoApproved ? "Storefront Approved & Live!" : "Application Ingested Successfully!"}
        </p>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          {autoApproved
            ? "Redirecting to your live storefront dashboard…"
            : "Re-routing to application verification telemetry…"}
        </p>
      </div>
    );
  }

  const isValid =
    storeName.trim().length >= 2 &&
    contactNumber.trim().length === 10 &&
    whatsappGroupLink.trim().length >= 5;

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl">
      {rejected && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-300">
          <p className="flex items-center gap-2 font-bold text-red-700 dark:text-red-200">
            <AlertCircle className="h-4 w-4" /> Previous submission was not approved
          </p>
          {rejectionNote && <p className="mt-1 font-mono">Feedback: {rejectionNote}</p>}
          <p className="mt-1 text-slate-500 dark:text-slate-400">You may recalibrate and submit an updated application below.</p>
        </div>
      )}

      <div>
        <label htmlFor="storeName" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Storefront Brand Name <span className="text-indigo-600 dark:text-indigo-400">*</span>
        </label>
        <input
          id="storeName"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          placeholder="e.g. Kofi Data Hub"
          required
          minLength={2}
          maxLength={60}
          className={inputCls}
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Visible to retail buyers. Your dedicated web slug is provisioned on approval.
        </p>
      </div>

      <div>
        <label htmlFor="contactNumber" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Primary Contact Phone <span className="text-indigo-600 dark:text-indigo-400">*</span>
        </label>
        <input
          id="contactNumber"
          type="tel"
          inputMode="tel"
          value={contactNumber}
          onChange={(e) => setContactNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
          placeholder="0241234567"
          required
          maxLength={10}
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor="whatsappGroupLink" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          WhatsApp Community Link <span className="text-indigo-600 dark:text-indigo-400">*</span>
        </label>
        <input
          id="whatsappGroupLink"
          type="text"
          value={whatsappGroupLink}
          onChange={(e) => setWhatsappGroupLink(e.target.value)}
          placeholder="https://chat.whatsapp.com/..."
          required
          minLength={5}
          maxLength={255}
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor="storeDesc" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Storefront Description <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <textarea
          id="storeDesc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell buyers about your fast non-expiry data bundles"
          rows={3}
          maxLength={600}
          className="w-full rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-50 dark:bg-[#070d18] px-3.5 py-2 font-mono text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:border-indigo-600 dark:focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-bold text-red-400">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={busy || !isValid}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:opacity-40 transition"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {busy ? "Transmitting Application…" : "Submit Storefront Application"}
      </button>
      <p className="text-center text-[11px] text-slate-500">
        Administrative review is usually rapid. Telemetry will update automatically.
      </p>
    </form>
  );
}
