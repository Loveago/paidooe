"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Check,
  Loader2,
  Phone,
  Search,
  ShieldCheck,
  Upload,
  AlertCircle,
  Clock,
  XCircle,
} from "lucide-react";
import { ThemeToggle } from "@/components/app-nav";

type TopTab = "submit" | "status";
type SubmitMode = "single" | "paste" | "upload";
type PublicStatus = "VERIFIED" | "PENDING" | "REJECTED" | "UNVERIFIED" | "UNKNOWN";

interface SubmitResult {
  submitted: number;
  alreadyVerified: number;
  alreadyPending: number;
  invalid: number;
  total: number;
  batchCode?: string | null;
}

interface StatusItem {
  number: string;
  status: PublicStatus;
  updatedAt: string | null;
}

interface StatusLookupResult {
  mode: "single" | "batch";
  code: string | null;
  createdAt: string | null;
  summary: {
    total: number;
    verified: number;
    pending: number;
    rejected: number;
    unverified: number;
    unknown: number;
  };
  items: StatusItem[];
}

function extractNumbersFromText(text: string): string[] {
  const phoneMatches = text.match(/(?:\+?233|0)\d{9}/g);
  if (phoneMatches && phoneMatches.length > 0) {
    return Array.from(new Set(phoneMatches));
  }
  const parts = text
    .split(/[\r\n,;\t ]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

function statusBadge(status: PublicStatus) {
  switch (status) {
    case "VERIFIED":
      return {
        label: "Verified",
        cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
        Icon: CheckCircle2,
      };
    case "PENDING":
      return {
        label: "Pending",
        cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
        Icon: Clock,
      };
    case "REJECTED":
      return {
        label: "Rejected",
        cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
        Icon: XCircle,
      };
    case "UNVERIFIED":
      return {
        label: "Unverified",
        cls: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
        Icon: AlertCircle,
      };
    default:
      return {
        label: "Unknown",
        cls: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30",
        Icon: AlertCircle,
      };
  }
}

export function VerifyPortal({
  showThemeToggle = false,
  embedded = false,
}: {
  showThemeToggle?: boolean;
  embedded?: boolean;
}) {
  const [topTab, setTopTab] = React.useState<TopTab>("submit");

  // Submit Verification state
  const [mode, setMode] = React.useState<SubmitMode>("single");
  const [singleNumber, setSingleNumber] = React.useState("");
  const [bulkText, setBulkText] = React.useState("");
  const [uploadedNumbers, setUploadedNumbers] = React.useState<string[]>([]);
  const [uploadedFileName, setUploadedFileName] = React.useState<string | null>(null);
  const [parsingFile, setParsingFile] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [result, setResult] = React.useState<SubmitResult | null>(null);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Check Status state
  const [statusQuery, setStatusQuery] = React.useState("");
  const [checkingStatus, setCheckingStatus] = React.useState(false);
  const [statusError, setStatusError] = React.useState("");
  const [statusResult, setStatusResult] = React.useState<StatusLookupResult | null>(null);

  const parsedBulk = React.useMemo(() => extractNumbersFromText(bulkText), [bulkText]);

  const activeNumbers = React.useMemo(() => {
    if (mode === "single") return singleNumber.trim() ? [singleNumber.trim()] : [];
    if (mode === "paste") return parsedBulk;
    return uploadedNumbers;
  }, [mode, singleNumber, parsedBulk, uploadedNumbers]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setResult(null);
    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls");

    if (isExcel) {
      setParsingFile(true);
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/public/verify/parse-excel", {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || "Could not read Excel file.");
          setUploadedNumbers([]);
          setUploadedFileName(null);
          return;
        }
        const nums: string[] = Array.isArray(data.numbers) ? data.numbers : [];
        setUploadedNumbers(nums);
        setUploadedFileName(file.name);
        if (data.truncated) {
          setError("Only the first 500 unique phone numbers from the Excel file will be submitted at once.");
        }
      } catch {
        setError("Network error while reading Excel file.");
        setUploadedNumbers([]);
        setUploadedFileName(null);
      } finally {
        setParsingFile(false);
      }
      return;
    }

    try {
      const text = await file.text();
      const nums = extractNumbersFromText(text);
      if (nums.length === 0) {
        setError("No phone numbers found in that file.");
        setUploadedNumbers([]);
        setUploadedFileName(null);
        return;
      }
      setUploadedNumbers(nums.slice(0, 500));
      setUploadedFileName(file.name);
      if (nums.length > 500) {
        setError("Only the first 500 unique entries from the file will be submitted at once.");
      }
    } catch {
      setError("Could not read file. Please upload a .txt, .csv, .xlsx, or .xls file.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResult(null);

    if (activeNumbers.length === 0) {
      setError("Please enter or upload at least one phone number.");
      return;
    }
    if (activeNumbers.length > 500) {
      setError("Maximum 500 numbers allowed per submission.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers: activeNumbers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Failed to submit verification request.");
        return;
      }
      setResult(data as SubmitResult);
      if (mode === "single") setSingleNumber("");
      if (mode === "paste") setBulkText("");
      if (mode === "upload") {
        setUploadedNumbers([]);
        setUploadedFileName(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = statusQuery.trim();
    if (!q) {
      setStatusError("Enter a phone number or tracking code (e.g. VRF-XXXXXX).");
      return;
    }
    setCheckingStatus(true);
    setStatusError("");
    setStatusResult(null);
    try {
      const res = await fetch(`/api/public/verify/status?query=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(data?.error || "Could not check verification status.");
        return;
      }
      setStatusResult(data as StatusLookupResult);
    } catch {
      setStatusError("Network error. Please try again.");
    } finally {
      setCheckingStatus(false);
    }
  };

  const card = (
    <div className="relative rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-6 sm:p-8 shadow-sm space-y-6">
      {showThemeToggle && (
        <div className="absolute right-4 top-4 sm:right-5 sm:top-5">
          <ThemeToggle />
        </div>
      )}

      {/* Header */}
      <div className="text-center space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          MTN Number Verification
        </h1>
        <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
          Submit numbers for verification or check status — no account required.
        </p>
      </div>

      {/* Top Navigation Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F1F5F9] dark:bg-[#1A1F2C] p-1 border border-[#E2E8F0] dark:border-[#252B3B]">
        <button
          type="button"
          onClick={() => setTopTab("submit")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
            topTab === "submit"
              ? "bg-white dark:bg-[#11141D] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
              : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Submit Verification</span>
        </button>
        <button
          type="button"
          onClick={() => setTopTab("status")}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
            topTab === "status"
              ? "bg-white dark:bg-[#11141D] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
              : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span>Check Verification Status</span>
        </button>
      </div>

      {/* SUBMIT TAB */}
      {topTab === "submit" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F1F5F9] dark:bg-[#1A1F2C] p-1">
            {(
              [
                { id: "single", label: "Single", icon: Phone },
                { id: "paste", label: "Bulk Paste", icon: ClipboardList },
                { id: "upload", label: "Upload File", icon: Upload },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setError("");
                  setResult(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === id
                    ? "bg-white dark:bg-[#11141D] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                    : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "single" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Phone Number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="e.g. 0241234567"
                  value={singleNumber}
                  onChange={(e) => setSingleNumber(e.target.value)}
                  disabled={submitting}
                  className="w-full h-11 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3.5 text-sm font-mono outline-none focus:border-amber-500"
                />
              </div>
            )}

            {mode === "paste" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold">Paste Numbers</label>
                  <span className="font-mono text-[#475569] dark:text-[#94A3B8]">
                    {parsedBulk.length} / 500
                  </span>
                </div>
                <textarea
                  rows={7}
                  placeholder={"0241234567\n0549876543\n0551122334"}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3.5 text-sm font-mono outline-none focus:border-amber-500"
                />
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Separate numbers by new lines, commas, or spaces. Headers &amp; GB columns are ignored automatically.
                </p>
              </div>
            )}

            {mode === "upload" && (
              <div className="space-y-2">
                <label className="block rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-6 text-center cursor-pointer hover:border-amber-500 transition-colors">
                  <Upload className="mx-auto h-6 w-6 text-[#64748B]" />
                  <p className="mt-2 text-xs font-semibold">
                    {parsingFile
                      ? "Reading Excel file…"
                      : uploadedFileName
                        ? uploadedFileName
                        : "Click to choose a .txt, .csv, .xlsx, or .xls file"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {uploadedNumbers.length > 0
                      ? `${uploadedNumbers.length} unique entries ready to submit`
                      : "Maximum 500 numbers per upload (Excel, CSV, or TXT)"}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv,.xlsx,.xls,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={handleFileChange}
                    disabled={submitting || parsingFile}
                    className="sr-only"
                  />
                </label>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="space-y-3">
                {result.batchCode && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Save this tracking code to check your batch status later!</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#090B10] border border-amber-500/30 px-3 py-2">
                      <span className="font-mono text-base font-black tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                        {result.batchCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(result.batchCode!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Code
                          </>
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusQuery(result.batchCode!);
                        setTopTab("status");
                      }}
                      className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 underline cursor-pointer"
                    >
                      Check status with this code →
                    </button>
                  </div>
                )}

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Verification request received</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                    <div>Submitted: <strong>{result.submitted}</strong></div>
                    <div>Already Verified: <strong>{result.alreadyVerified}</strong></div>
                    <div>Already Pending: <strong>{result.alreadyPending}</strong></div>
                    <div>Invalid: <strong>{result.invalid}</strong></div>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || activeNumbers.length === 0}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-sm font-bold text-slate-950 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting…</span>
                </>
              ) : (
                <span>
                  Submit Request{activeNumbers.length > 1 ? ` (${activeNumbers.length})` : ""}
                </span>
              )}
            </button>
          </form>
        </div>
      )}

      {/* CHECK STATUS TAB */}
      {topTab === "status" && (
        <div className="space-y-4">
          <form onSubmit={handleCheckStatus} className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">
                Phone Number or Batch Tracking Code
              </label>
              <input
                type="text"
                placeholder="e.g. 0241234567 or VRF-8K4M2P"
                value={statusQuery}
                onChange={(e) => setStatusQuery(e.target.value)}
                disabled={checkingStatus}
                className="w-full h-11 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3.5 text-sm font-mono outline-none focus:border-amber-500"
              />
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                For single numbers, enter the phone number. For bulk submissions, enter your <strong>VRF-XXXXXX</strong> code.
              </p>
            </div>

            <button
              type="submit"
              disabled={checkingStatus || !statusQuery.trim()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-sm font-bold text-slate-950 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {checkingStatus ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking Status…</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Check Status</span>
                </>
              )}
            </button>
          </form>

          {statusError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{statusError}</span>
            </div>
          )}

          {statusResult && (
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold">
                  {statusResult.mode === "batch"
                    ? `Batch ${statusResult.code}`
                    : "Number Status"}
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {statusResult.summary.total} number{statusResult.summary.total === 1 ? "" : "s"}
                </span>
              </div>

              {statusResult.mode === "batch" && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5">
                    Verified: {statusResult.summary.verified}
                  </span>
                  <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2.5 py-0.5">
                    Pending: {statusResult.summary.pending}
                  </span>
                  <span className="rounded-full bg-orange-500/15 text-orange-700 dark:text-orange-300 px-2.5 py-0.5">
                    Unverified: {statusResult.summary.unverified}
                  </span>
                  <span className="rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2.5 py-0.5">
                    Rejected: {statusResult.summary.rejected}
                  </span>
                  <span className="rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-300 px-2.5 py-0.5">
                    Unknown: {statusResult.summary.unknown}
                  </span>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#252B3B] rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D]">
                {statusResult.items.map((item) => {
                  const badge = statusBadge(item.status);
                  const BadgeIcon = badge.Icon;
                  return (
                    <div
                      key={item.number}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-semibold">{item.number}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                      >
                        <BadgeIcon className="h-3 w-3" />
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="mx-auto w-full max-w-lg py-4 sm:py-8">
        {card}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">{card}</div>
    </div>
  );
}
