"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Globe,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  ShieldCheck,
  FileText,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface CustomDomainCardProps {
  vpsIp: string;
  initialDomain: string | null;
  initialStatus: string;
  initialError: string | null;
  initialVerifiedAt: string | null;
}

export function CustomDomainCard({
  vpsIp,
  initialDomain,
  initialStatus,
  initialError,
  initialVerifiedAt,
}: CustomDomainCardProps) {
  const { toast } = useToast();
  const [domainInput, setDomainInput] = useState(initialDomain ?? "");
  const [savedDomain, setSavedDomain] = useState<string | null>(initialDomain);
  const [status, setStatus] = useState<string>(initialStatus || "NONE");
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(initialVerifiedAt);

  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast("Copied to clipboard!", "success");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast("Failed to copy", "error");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainInput.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/storefront/custom-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Could not save domain.");
        toast(json.error || "Could not save domain.", "error");
        return;
      }
      setSavedDomain(json.customDomain);
      setDomainInput(json.customDomain);
      setStatus(json.customDomainStatus || "PENDING_DNS");
      setErrorMsg(null);
      setVerifiedAt(null);
      toast("Domain saved! Now point your DNS records below and click Verify.", "success");
    } catch {
      toast("Connection error while saving domain.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyConfirmed = async () => {
    setShowConfirmModal(false);
    setVerifying(true);
    setStatus("VERIFYING");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/storefront/custom-domain/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dnsConfirmed: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setStatus(json.status || "FAILED");
        setErrorMsg(json.error || "Domain verification failed.");
        toast(json.error || "Domain verification failed.", "error");
        return;
      }
      setStatus("ACTIVE");
      setErrorMsg(null);
      setVerifiedAt(new Date().toISOString());
      toast(`Domain ${json.domain} is now live with HTTPS!`, "success");
    } catch {
      setStatus("FAILED");
      setErrorMsg("Connection error during verification.");
      toast("Connection error during verification.", "error");
    } finally {
      setVerifying(false);
    }
  };

  const handleRemove = async () => {
    if (!savedDomain) return;
    const ok = window.confirm(`Disconnect ${savedDomain} from your storefront?`);
    if (!ok) return;
    setRemoving(true);
    try {
      const res = await fetch("/api/storefront/custom-domain", { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast(json.error || "Failed to remove domain", "error");
        return;
      }
      setSavedDomain(null);
      setDomainInput("");
      setStatus("NONE");
      setErrorMsg(null);
      setVerifiedAt(null);
      toast("Custom domain disconnected.", "info");
    } catch {
      toast("Failed to remove domain.", "error");
    } finally {
      setRemoving(false);
    }
  };

  const badge = (() => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> Live (HTTPS)
          </span>
        );
      case "VERIFYING":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
            <Spinner className="h-3 w-3" /> Verifying SSL…
          </span>
        );
      case "PENDING_DNS":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5" /> Waiting for DNS
          </span>
        );
      case "FAILED":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" /> Verification Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Not connected
          </span>
        );
    }
  })();

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-5 sm:p-6 shadow-xl space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Custom Domain
              </h2>
              {badge}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Connect your own domain (we recommend buying it from <strong>Cloudflare</strong> for instant DNS and at-cost pricing).
            </p>
          </div>
        </div>

        {status === "ACTIVE" && savedDomain && (
          <a
            href={`https://${savedDomain}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0"
          >
            <span>https://{savedDomain}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {/* Step 1: Enter & Save Domain */}
      <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder="myshop.com"
          className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3.5 text-base sm:text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={saving || verifying || !domainInput.trim()}
          className="h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 text-xs sm:text-sm font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          {saving ? "Saving..." : savedDomain ? "Update Domain" : "Save Domain"}
        </button>
      </form>

      {/* Error banner */}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Step 2: Cloudflare DNS Guide */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Step 2: Point your DNS on Cloudflare to our server IP
          </p>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/storefront/custom-domain-guide"
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
            >
              <FileText className="h-3 w-3" />
              Setup Guide / PDF
            </Link>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/15 px-2 py-0.5 rounded-full">
              Grey cloud only
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1322]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">IPv4 Address (Value)</th>
                <th className="px-3 py-2">Proxy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              <tr>
                <td className="px-3 py-2 font-bold text-indigo-600 dark:text-indigo-400">A</td>
                <td className="px-3 py-2">@</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(vpsIp, "apex")}
                    className="inline-flex items-center gap-1.5 hover:text-indigo-600 cursor-pointer"
                  >
                    <span>{vpsIp}</span>
                    {copiedKey === "apex" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3 w-3 opacity-60" />}
                  </button>
                </td>
                <td className="px-3 py-2 font-sans text-[11px] text-slate-600 dark:text-slate-300">
                  DNS only (Grey)
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-bold text-indigo-600 dark:text-indigo-400">A</td>
                <td className="px-3 py-2">www</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(vpsIp, "www")}
                    className="inline-flex items-center gap-1.5 hover:text-indigo-600 cursor-pointer"
                  >
                    <span>{vpsIp}</span>
                    {copiedKey === "www" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3 w-3 opacity-60" />}
                  </button>
                </td>
                <td className="px-3 py-2 font-sans text-[11px] text-slate-600 dark:text-slate-300">
                  DNS only (Grey)
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          In Cloudflare, click the orange cloud next to both records so it turns <strong>grey (DNS only)</strong> before clicking Verify. This lets our system issue your free SSL certificate automatically.
        </p>
      </div>

      {/* Step 3: Verify & Remove Actions */}
      {savedDomain && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={verifying || removing}
              onClick={() => setShowConfirmModal(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs sm:text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {verifying ? (
                <>
                  <Spinner className="h-4 w-4" />
                  <span>Verifying &amp; Issuing SSL...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>{status === "ACTIVE" ? "Re-verify SSL" : "Verify & Activate Domain"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={removing || verifying}
              onClick={handleRemove}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{removing ? "Removing..." : "Remove"}</span>
            </button>
          </div>

          {verifiedAt && status === "ACTIVE" && (
            <p className="text-[11px] text-slate-400">
              Verified {new Date(verifiedAt).toLocaleDateString()}
            </p>
          )}
        </div>
      )}

      {/* Confirmation Pop-up BEFORE Verify & Activate */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setShowConfirmModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1322] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Have you pointed the DNS?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                aria-label="Close"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Before we verify <strong className="font-mono">{savedDomain}</strong> and issue your SSL certificate, please confirm you have done the following:
            </p>

            <ul className="space-y-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 text-xs text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Added an <strong className="font-mono">A</strong> record for <strong className="font-mono">@</strong> pointing to <strong className="font-mono">{vpsIp}</strong>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Added an <strong className="font-mono">A</strong> record for <strong className="font-mono">www</strong> pointing to <strong className="font-mono">{vpsIp}</strong>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Set Cloudflare Proxy status to <strong>DNS only (grey cloud)</strong>
                </span>
              </li>
            </ul>

            <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                No, I&apos;ll do it first
              </button>
              <button
                type="button"
                onClick={handleVerifyConfirmed}
                className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer"
              >
                Yes, Verify &amp; Activate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
