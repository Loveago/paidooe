"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Phone,
  ShieldCheck,
  Upload,
  AlertCircle,
} from "lucide-react";

type Mode = "single" | "paste" | "upload";

interface SubmitResult {
  submitted: number;
  alreadyVerified: number;
  alreadyPending: number;
  invalid: number;
  total: number;
}

function extractNumbersFromText(text: string): string[] {
  const parts = text
    .split(/[\r\n,;\t ]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

export default function PublicVerifyPage() {
  const [mode, setMode] = React.useState<Mode>("single");
  const [singleNumber, setSingleNumber] = React.useState("");
  const [bulkText, setBulkText] = React.useState("");
  const [uploadedNumbers, setUploadedNumbers] = React.useState<string[]>([]);
  const [uploadedFileName, setUploadedFileName] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [result, setResult] = React.useState<SubmitResult | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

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
      setError("Could not read file. Please upload a plain .txt or .csv file.");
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-6 sm:p-8 shadow-sm space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              MTN Number Verification
            </h1>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Submit a single number, paste a list, or upload a TXT/CSV file — no account required.
            </p>
          </div>

          {/* Mode Tabs */}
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

          {/* Form */}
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
                  Separate numbers by new lines, commas, or spaces.
                </p>
              </div>
            )}

            {mode === "upload" && (
              <div className="space-y-2">
                <label className="block rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-6 text-center cursor-pointer hover:border-amber-500 transition-colors">
                  <Upload className="mx-auto h-6 w-6 text-[#64748B]" />
                  <p className="mt-2 text-xs font-semibold">
                    {uploadedFileName ? uploadedFileName : "Click to choose a .txt or .csv file"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {uploadedNumbers.length > 0
                      ? `${uploadedNumbers.length} unique entries ready to submit`
                      : "Maximum 500 numbers per upload"}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv,text/plain,text/csv"
                    onChange={handleFileChange}
                    disabled={submitting}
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
      </div>
    </div>
  );
}
