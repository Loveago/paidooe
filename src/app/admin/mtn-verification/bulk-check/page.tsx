"use client";

import * as React from "react";
import Link from "next/link";
import { PageHeader, Spinner, EmptyState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import {
  ArrowLeft,
  UploadCloud,
  Play,
  Pause,
  XCircle,
  RefreshCw,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { formatDateTime } from "@/lib/types";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";

interface BulkCheckJob {
  id: string;
  name: string | null;
  status: "QUEUED" | "RUNNING" | "PAUSED" | "COMPLETED" | "CANCELLED" | "FAILED" | string;
  totalNumbers: number;
  checkedCount: number;
  acceptedCount: number;
  unverifiedCount: number;
  skippedCount: number;
  errorCount: number;
  requestsPerMinute: number;
  skipAlreadyAccepted: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastError: string | null;
  createdBy: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

const UPLOAD_CHUNK_SIZE = 25_000;

function formatEta(remainingNumbers: number, requestsPerMinute: number): string {
  const perMin = Math.max(1, requestsPerMinute) * 500;
  if (remainingNumbers <= 0) return "Done";
  const mins = Math.ceil(remainingNumbers / perMin);
  if (mins < 60) return `~${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `~${hrs}h ${remMins}m` : `~${hrs}h`;
}

function parseClientNumbers(rawText: string): string[] {
  const seen = new Set<string>();
  const tokens = rawText.split(/[\s,;|]+/);
  for (let i = 0; i < tokens.length; i++) {
    const cleaned = tokens[i].replace(/[^\d+]/g, "").trim();
    if (!cleaned || cleaned.length < 9) continue;
    const norm = normalizeGhanaPhoneNumber(cleaned);
    if (isValidGhanaPhoneNumber(norm)) seen.add(norm);
  }
  return Array.from(seen);
}

const STATUS_STYLES: Record<string, string> = {
  RUNNING: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30",
  QUEUED: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  PAUSED: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30",
  COMPLETED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  CANCELLED: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30",
  FAILED: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

export default function TopUpGhBulkCheckPage() {
  const { toast } = useToast();

  const [jobs, setJobs] = React.useState<BulkCheckJob[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedJobId, setSelectedJobId] = React.useState<string | null>(null);

  // Create form state
  const [jobName, setJobName] = React.useState("");
  const [requestsPerMinute, setRequestsPerMinute] = React.useState(5);
  const [skipAlreadyAccepted, setSkipAlreadyAccepted] = React.useState(true);
  const [rawText, setRawText] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<{
    done: number;
    total: number;
    inserted: number;
  } | null>(null);
  const [autoRunnerEnabled, setAutoRunnerEnabled] = React.useState(true);
  const [tickBusy, setTickBusy] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const fetchJobs = React.useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch("/api/admin/mtn-verification/bulk-check/jobs", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      const list: BulkCheckJob[] = d.jobs ?? [];
      setJobs(list);
      setSelectedJobId((prev) => {
        const isActiveStatus = (s: string) => s === "RUNNING" || s === "QUEUED" || s === "PAUSED";
        // Only auto-select active jobs for the top panel so COMPLETED (100%) jobs
        // move straight into History and don't linger at the top.
        if (prev) {
          const found = list.find((j) => j.id === prev);
          if (found && isActiveStatus(found.status)) return found.id;
        }
        return list.find((j) => isActiveStatus(j.status))?.id ?? null;
      });
    } catch {
      // ignore
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const activeJob = React.useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );

  // Poll jobs every 5s while any job is RUNNING
  const hasRunningJob = jobs.some((j) => j.status === "RUNNING");
  React.useEffect(() => {
    if (!hasRunningJob) return;
    const id = setInterval(() => fetchJobs(true), 5000);
    return () => clearInterval(id);
  }, [hasRunningJob, fetchJobs]);

  // Built-in browser auto-runner: triggers the rate-limited server tick every 6s (or job's interval)
  // Server-side atomic locking guarantees safe rate limiting even across multiple tabs/PM2 workers.
  React.useEffect(() => {
    if (!autoRunnerEnabled) return;
    const running = jobs.find((j) => j.status === "RUNNING");
    if (!running) return;

    const intervalMs = Math.max(6000, Math.ceil(60_000 / Math.min(10, Math.max(1, running.requestsPerMinute))));
    let cancelled = false;

    const runTick = async () => {
      if (cancelled || tickBusy) return;
      setTickBusy(true);
      try {
        await fetch("/api/admin/mtn-verification/bulk-check/tick", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId: running.id }),
        });
        if (!cancelled) await fetchJobs(true);
      } catch {
        // ignore transient network errors
      } finally {
        if (!cancelled) setTickBusy(false);
      }
    };

    const timer = setInterval(runTick, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [autoRunnerEnabled, jobs, tickBusy, fetchJobs]);

  const handleQueueAndStart = async () => {
    if (!selectedFile && !rawText.trim()) {
      toast("Paste MTN numbers or upload a .txt / .csv file first", "error");
      return;
    }

    setUploading(true);
    setUploadProgress({ done: 0, total: 0, inserted: 0 });

    try {
      const isExcelFile =
        selectedFile != null &&
        /\.(xlsx|xlsm|xls)$/i.test(selectedFile.name || "");

      if (isExcelFile && selectedFile && /\.xls$/i.test(selectedFile.name) && !/\.xlsx$/i.test(selectedFile.name)) {
        toast("Legacy .xls files aren't supported. Please save as .xlsx or .csv.", "error");
        setUploading(false);
        setUploadProgress(null);
        return;
      }

      const pastedNumbers = rawText.trim() ? parseClientNumbers(rawText) : [];
      let textFileNumbers: string[] = [];

      if (selectedFile && !isExcelFile) {
        const fileText = await selectedFile.text();
        textFileNumbers = parseClientNumbers(fileText);
      }

      const combinedTextNumbers = Array.from(new Set([...pastedNumbers, ...textFileNumbers]));

      if (!isExcelFile && combinedTextNumbers.length === 0) {
        toast("No valid Ghana phone numbers found in your input.", "error");
        setUploading(false);
        setUploadProgress(null);
        return;
      }

      // 1. Create job
      const defaultName = selectedFile?.name
        ? selectedFile.name
        : `MTN Bulk Check (${combinedTextNumbers.length.toLocaleString()})`;

      const createRes = await fetch("/api/admin/mtn-verification/bulk-check/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: jobName.trim() || defaultName,
          requestsPerMinute,
          skipAlreadyAccepted,
        }),
      });
      if (!createRes.ok) {
        const err = await createRes.json().catch(() => null);
        throw new Error(err?.error || "Failed to create bulk check job");
      }
      const { job } = await createRes.json();
      setSelectedJobId(job.id);

      let totalInserted = 0;

      // 2a. If Excel file selected, upload directly to server-side ExcelJS parser
      if (isExcelFile && selectedFile) {
        const form = new FormData();
        form.append("file", selectedFile);
        const excelRes = await fetch(`/api/admin/mtn-verification/bulk-check/jobs/${job.id}/upload-excel`, {
          method: "POST",
          body: form,
        });
        if (!excelRes.ok) {
          const err = await excelRes.json().catch(() => null);
          throw new Error(err?.error || "Failed to parse and queue Excel file");
        }
        const excelData = await excelRes.json();
        totalInserted += Number(excelData.inserted || 0);
      }

      // 2b. Upload any pasted / txt / csv numbers in chunks of 25,000
      if (combinedTextNumbers.length > 0) {
        setUploadProgress({ done: 0, total: combinedTextNumbers.length, inserted: totalInserted });
        for (let i = 0; i < combinedTextNumbers.length; i += UPLOAD_CHUNK_SIZE) {
          const chunk = combinedTextNumbers.slice(i, i + UPLOAD_CHUNK_SIZE);
          const upRes = await fetch(`/api/admin/mtn-verification/bulk-check/jobs/${job.id}/upload`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ numbers: chunk }),
          });
          if (!upRes.ok) {
            const err = await upRes.json().catch(() => null);
            throw new Error(err?.error || `Failed uploading chunk starting at ${i + 1}`);
          }
          const upData = await upRes.json();
          totalInserted += Number(upData.inserted || 0);
          setUploadProgress({
            done: Math.min(combinedTextNumbers.length, i + chunk.length),
            total: combinedTextNumbers.length,
            inserted: totalInserted,
          });
        }
      }

      // 3. Start job immediately
      await fetch(`/api/admin/mtn-verification/bulk-check/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "START" }),
      });

      // Kick off the first batch immediately
      fetch("/api/admin/mtn-verification/bulk-check/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      }).catch(() => {});

      toast(`Queued ${totalInserted.toLocaleString()} numbers and started verification!`, "success");
      setRawText("");
      setSelectedFile(null);
      setJobName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await fetchJobs(true);
    } catch (err: any) {
      toast(err?.message || "Failed to queue bulk check", "error");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleJobAction = async (
    jobId: string,
    action: "START" | "PAUSE" | "RESUME" | "CANCEL" | "REFRESH"
  ) => {
    setActionBusy(`${jobId}:${action}`);
    try {
      const res = await fetch(`/api/admin/mtn-verification/bulk-check/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error || "Action failed");
      }
      if (action === "START" || action === "RESUME") {
        fetch("/api/admin/mtn-verification/bulk-check/tick", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId }),
        }).catch(() => {});
      }
      toast(`Job ${action.toLowerCase()} completed`, "success");
      await fetchJobs(true);
    } catch (err: any) {
      toast(err?.message || "Failed to update job", "error");
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteJob = async (job: BulkCheckJob) => {
    if (
      !window.confirm(
        `Delete "${job.name || job.id}" and all ${job.totalNumbers.toLocaleString()} queued item rows? Numbers already saved in Accepted / Unverified lists will remain untouched.`
      )
    ) {
      return;
    }
    setActionBusy(`${job.id}:DELETE`);
    try {
      const res = await fetch(`/api/admin/mtn-verification/bulk-check/jobs/${job.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error || "Failed to delete job");
      }
      toast("Job and queued items deleted (database space freed)", "success");
      await fetchJobs(true);
    } catch (err: any) {
      toast(err?.message || "Error deleting job", "error");
    } finally {
      setActionBusy(null);
    }
  };

  const handleRunOneBatchNow = async (jobId: string) => {
    setTickBusy(true);
    try {
      const res = await fetch("/api/admin/mtn-verification/bulk-check/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const d = await res.json().catch(() => ({}));
      if (d?.processed) {
        toast(
          `Batch checked: ${d.accepted ?? 0} accepted, ${d.unverified ?? 0} unverified, ${d.skipped ?? 0} skipped`,
          "success"
        );
      } else {
        toast(d?.message || "Waiting for next rate-limit slot", "info");
      }
      await fetchJobs(true);
    } catch {
      toast("Failed to run batch", "error");
    } finally {
      setTickBusy(false);
    }
  };

  const activeProcessed = activeJob
    ? activeJob.acceptedCount + activeJob.unverifiedCount + activeJob.skippedCount + activeJob.errorCount
    : 0;
  const activePending = activeJob ? Math.max(0, activeJob.totalNumbers - activeProcessed) : 0;
  const activePct =
    activeJob && activeJob.totalNumbers > 0
      ? Math.min(100, Math.round((activeProcessed / activeJob.totalNumbers) * 1000) / 10)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          href="/admin/mtn-verification"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to MTN Verification
        </Link>
      </div>

      <PageHeader
        title="TopUpGH Bulk Number Verification"
        description="Queue 1,000,000+ MTN numbers and verify via POST /beneficiaries/check (500/request × up to 10 req/min = 5,000 numbers/min)"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <label className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-card cursor-pointer">
              <input
                type="checkbox"
                checked={autoRunnerEnabled}
                onChange={(e) => setAutoRunnerEnabled(e.target.checked)}
                className="rounded border-border"
              />
              Auto-run while page is open
            </label>
            <Button variant="outline" size="sm" onClick={() => fetchJobs()}>
              <RefreshCw className="h-4 w-4 mr-1.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Info Banner */}
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-sm text-indigo-900 dark:text-indigo-100 flex items-start gap-3">
        <Zap className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">Dedicated Rate Allocation: {requestsPerMinute} req/min ({(requestsPerMinute * 500).toLocaleString()} numbers/min)</p>
          <p className="text-xs opacity-90">
            Accepted numbers are saved to <strong>Accepted MTN Numbers</strong> tagged{" "}
            <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">GH Connect verified by GH Connect</code>.
            Unverified numbers are saved to <strong>Blocked / Unverified</strong> with status{" "}
            <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">UNVERIFIED</code>.
            <strong> Runs automatically in the server background</strong> — you can safely close this page after uploading. Once a job completes, its queued item rows are auto-deleted to free up database space.
          </p>
        </div>
      </div>

      {/* Upload / Paste Card */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Queue New Bulk Verification Job</h2>
            <p className="text-xs text-muted-foreground">
              Paste numbers below or upload an Excel (<code>.xlsx</code>), <code>.csv</code>, or <code>.txt</code> file (recommended for 100k–1M+ numbers).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Job Name (optional)</label>
            <input
              type="text"
              value={jobName}
              onChange={(e) => setJobName(e.target.value)}
              placeholder="e.g. MTN 1M Import Dec 21"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Requests per minute (max 10)
            </label>
            <select
              value={requestsPerMinute}
              onChange={(e) => setRequestsPerMinute(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {[5, 4, 3, 2, 1, 6, 7, 8, 9, 10].map((r) => (
                <option key={r} value={r}>
                  {r} req/min ({(r * 500).toLocaleString()} numbers/min){r === 5 ? " — Default" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={skipAlreadyAccepted}
                onChange={(e) => setSkipAlreadyAccepted(e.target.checked)}
                className="rounded border-border"
              />
              Skip numbers already verified by TopUpGH
            </label>
          </div>
        </div>

        {/* Paste Textarea */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Paste MTN Numbers (one per line, comma, or space separated)
          </label>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={6}
            placeholder={"0244100459\n233541234567\n+233 55 123 4567\n..."}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            disabled={uploading}
          />
        </div>

        {/* File Upload + Action Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xlsm,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/plain,text/csv"
              className="hidden"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud className="h-4 w-4 mr-1.5" />
              {selectedFile ? selectedFile.name : "Upload .xlsx / .csv / .txt"}
            </Button>
            {selectedFile && (
              <button
                type="button"
                className="text-xs text-rose-500 hover:underline"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                Remove file
              </button>
            )}
          </div>

          <Button
            onClick={handleQueueAndStart}
            disabled={uploading || (!selectedFile && !rawText.trim())}
            className="bg-gradient-to-r from-[#4F46E5] to-[#6366F1] text-white hover:opacity-95"
          >
            {uploading ? (
              <>
                <Spinner className="h-4 w-4 mr-2" />
                {uploadProgress && uploadProgress.total > 0
                  ? `Uploading ${uploadProgress.done.toLocaleString()} / ${uploadProgress.total.toLocaleString()}...`
                  : "Preparing..."}
              </>
            ) : (
              <>
                <Play className="h-4 w-4 mr-1.5" />
                Queue & Start Verification
              </>
            )}
          </Button>
        </div>

        {uploadProgress && uploadProgress.total > 0 && (
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#4F46E5] to-[#6366F1] transition-all"
                style={{ width: `${Math.round((uploadProgress.done / uploadProgress.total) * 100)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Uploaded {uploadProgress.done.toLocaleString()} of {uploadProgress.total.toLocaleString()} unique numbers ({uploadProgress.inserted.toLocaleString()} newly queued).
            </p>
          </div>
        )}
      </div>

      {/* Active Job Progress Card */}
      {activeJob && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold">{activeJob.name || activeJob.id}</h2>
                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border ${
                    STATUS_STYLES[activeJob.status] || STATUS_STYLES.QUEUED
                  }`}
                >
                  {activeJob.status}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Rate: {activeJob.requestsPerMinute} req/min ({(activeJob.requestsPerMinute * 500).toLocaleString()}/min) • ETA:{" "}
                <strong>{activeJob.status === "COMPLETED" ? "Done" : formatEta(activePending, activeJob.requestsPerMinute)}</strong>
                {activeJob.lastRunAt ? ` • Last batch: ${formatDateTime(activeJob.lastRunAt)}` : ""}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {activeJob.status === "RUNNING" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={tickBusy}
                    onClick={() => handleRunOneBatchNow(activeJob.id)}
                  >
                    <Zap className="h-3.5 w-3.5 mr-1" />
                    {tickBusy ? "Checking..." : "Run Batch Now"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === `${activeJob.id}:PAUSE`}
                    onClick={() => handleJobAction(activeJob.id, "PAUSE")}
                  >
                    <Pause className="h-3.5 w-3.5 mr-1" />
                    Pause
                  </Button>
                </>
              )}
              {(activeJob.status === "PAUSED" || activeJob.status === "QUEUED") && (
                <Button
                  size="sm"
                  onClick={() => handleJobAction(activeJob.id, "RESUME")}
                  disabled={actionBusy === `${activeJob.id}:RESUME`}
                >
                  <Play className="h-3.5 w-3.5 mr-1" />
                  Resume
                </Button>
              )}
              {!["COMPLETED", "CANCELLED"].includes(activeJob.status) && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                  onClick={() => handleJobAction(activeJob.id, "CANCEL")}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" />
                  Cancel
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleJobAction(activeJob.id, "REFRESH")}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                Recount
              </Button>
            </div>
          </div>

          {activeJob.lastError && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{activeJob.lastError}</span>
            </div>
          )}

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium">
              <span>
                {activeProcessed.toLocaleString()} / {activeJob.totalNumbers.toLocaleString()} processed
              </span>
              <span>{activePct}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#4F46E5] to-[#6366F1] transition-all duration-300"
                style={{ width: `${activePct}%` }}
              />
            </div>
          </div>

          {/* Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> Pending
              </p>
              <p className="text-lg font-bold mt-0.5">{activePending.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Accepted
              </p>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                {activeJob.acceptedCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Unverified
              </p>
              <p className="text-lg font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                {activeJob.unverifiedCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Skipped
              </p>
              <p className="text-lg font-bold mt-0.5">{activeJob.skippedCount.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">Errors</p>
              <p className="text-lg font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                {activeJob.errorCount.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={`/api/admin/mtn-verification/bulk-check/jobs/${activeJob.id}/export?status=ACCEPTED&format=txt`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Accepted (.txt)
              </Button>
            </a>
            <a
              href={`/api/admin/mtn-verification/bulk-check/jobs/${activeJob.id}/export?status=UNVERIFIED&format=txt`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Unverified (.txt)
              </Button>
            </a>
            <a
              href={`/api/admin/mtn-verification/bulk-check/jobs/${activeJob.id}/export?status=UNVERIFIED&format=csv`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Unverified (.csv)
              </Button>
            </a>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
              disabled={actionBusy === `${activeJob.id}:DELETE`}
              onClick={() => handleDeleteJob(activeJob)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Delete Job Items
            </Button>
          </div>
        </div>
      )}

      {/* Job History Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-base font-semibold">Bulk Verification Job History</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No bulk check jobs yet"
              description="Paste MTN numbers or upload a .txt / .csv file above to start verifying in bulk."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Job</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Total</th>
                  <th className="text-right px-4 py-3 font-medium">Accepted</th>
                  <th className="text-right px-4 py-3 font-medium">Unverified</th>
                  <th className="text-right px-4 py-3 font-medium">Skipped</th>
                  <th className="text-right px-4 py-3 font-medium">Rate</th>
                  <th className="text-left px-4 py-3 font-medium">Created</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {jobs.map((job) => (
                  <tr
                    key={job.id}
                    onClick={() => setSelectedJobId(job.id)}
                    className={`cursor-pointer hover:bg-muted/40 transition-colors ${
                      job.id === selectedJobId ? "bg-indigo-500/5" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-medium max-w-[220px] truncate">
                      {job.name || job.id}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border ${
                          STATUS_STYLES[job.status] || STATUS_STYLES.QUEUED
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{job.totalNumbers.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                      {job.acceptedCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-600 dark:text-amber-400">
                      {job.unverifiedCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      {job.skippedCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-xs">{job.requestsPerMinute}/min</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(job.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                        onClick={() => handleDeleteJob(job)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
