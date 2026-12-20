"use client";

import * as React from "react";
import { Plus, Copy, Check, Key, Power, RefreshCw, Trash2, ShieldAlert, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner, EmptyState } from "@/components/shared";
import { StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast";
import { formatDateTime } from "@/lib/types";

interface CredentialRow {
  id: string;
  name: string;
  environment: string;
  keyPrefix: string;
  status: string;
  scopes: string;
  rateLimitPerMin: number;
  dailyLimit: number;
  requestCount: number;
  lastUsedAt: string | null;
  createdAt: string;
}

export function DeveloperCredentials({
  isApprovedForProduction,
  applicationStatus,
}: {
  isApprovedForProduction: boolean;
  applicationStatus: string;
}) {
  const { toast } = useToast();
  const [credentials, setCredentials] = React.useState<CredentialRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [createName, setCreateName] = React.useState("");
  const [createEnv, setCreateEnv] = React.useState<"PRODUCTION" | "SANDBOX">(
    isApprovedForProduction ? "PRODUCTION" : "SANDBOX"
  );
  const [creating, setCreating] = React.useState(false);
  const [newKeyModal, setNewKeyModal] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/developer/credentials");
      const json = await res.json();
      setCredentials(json.credentials ?? []);
    } catch {
      toast("Failed to load API credentials", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createName.trim()) return;

    if (createEnv === "PRODUCTION" && !isApprovedForProduction) {
      toast("Production credentials require an approved API application", "error");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/developer/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: createName.trim(), environment: createEnv }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error ?? "Failed to generate key", "error");
        return;
      }
      setShowCreateModal(false);
      setCreateName("");
      setNewKeyModal(json.apiKey);
      try {
        localStorage.setItem("toppify_playground_api_key", json.apiKey);
      } catch {}
      toast("Credential created successfully", "success");
      load();
    } catch {
      toast("Failed to create credential", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (id: string, action: "DISABLE" | "ENABLE" | "REVOKE" | "ROTATE") => {
    if (action === "REVOKE" && !confirm("Are you sure you want to permanently revoke this credential? Any system using it will immediately fail.")) {
      return;
    }

    try {
      const res = await fetch(`/api/developer/credentials/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error ?? "Action failed", "error");
        return;
      }

      if (action === "ROTATE" && json.newApiKey) {
        setNewKeyModal(json.newApiKey);
        try {
          localStorage.setItem("toppify_playground_api_key", json.newApiKey);
        } catch {}
        toast("Key rotated successfully. Save your new key.", "success");
      } else {
        toast(`Credential ${action.toLowerCase()}d`, "success");
      }
      load();
    } catch {
      toast("Failed to update credential", "error");
    }
  };

  const copyKey = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast("API key copied to clipboard", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] dark:border-[#252B3B] pb-4">
        <div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">API Authentication Credentials</h2>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Generate and rotate cryptographic access keys for your automated telecom endpoints.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] dark:bg-[#6366F1] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#4338CA] dark:hover:bg-[#4F46E5] transition cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Generate New Key
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-8 w-8 text-[#4F46E5] dark:text-[#6366F1]" />
          </div>
        ) : credentials.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="h-12 w-12 rounded-xl bg-[#4F46E5]/10 dark:bg-[#6366F1]/10 border border-[#4F46E5]/20 dark:border-[#6366F1]/20 text-[#4F46E5] dark:text-[#6366F1] flex items-center justify-center mx-auto">
              <Key className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">No API credentials generated yet</p>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] max-w-sm mx-auto">
              Create your first credential to authorize REST requests against the Toppify gateway.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] dark:bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] dark:hover:bg-[#4F46E5]"
            >
              <Plus className="h-4 w-4" /> Create Key
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider text-[11px] font-bold">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Credential &amp; Key Prefix</th>
                  <th className="px-4 py-3.5 font-bold">Environment</th>
                  <th className="px-4 py-3.5 font-bold">Status</th>
                  <th className="px-4 py-3.5 font-bold">Requests</th>
                  <th className="px-4 py-3.5 font-bold">Rate Limit</th>
                  <th className="hidden px-4 py-3.5 font-bold md:table-cell">Last Used</th>
                  <th className="px-5 py-3.5 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B]">
                {credentials.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F1F5F9]/60 dark:hover:bg-white/[0.03] transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{c.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#4F46E5] dark:text-[#6366F1]">{c.keyPrefix}••••••••••••</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-md px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                          c.environment === "PRODUCTION"
                            ? "bg-[#4F46E5]/10 dark:bg-[#6366F1]/10 text-[#4F46E5] dark:text-[#6366F1] border-[#4F46E5]/30 dark:border-[#6366F1]/30"
                            : "bg-[#D97706]/10 dark:bg-[#F59E0B]/10 text-[#D97706] dark:text-[#F59E0B] border-[#D97706]/30 dark:border-[#F59E0B]/30"
                        }`}
                      >
                        {c.environment}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                      {c.requestCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-[#475569] dark:text-[#94A3B8] font-mono">
                      {c.rateLimitPerMin}/min
                    </td>
                    <td className="hidden px-4 py-3.5 text-[#475569] dark:text-[#94A3B8] font-mono md:table-cell">
                      {c.lastUsedAt ? formatDateTime(c.lastUsedAt) : "Never"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {c.status === "ACTIVE" ? (
                          <button
                            onClick={() => handleAction(c.id, "DISABLE")}
                            title="Disable Key"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#D97706]/40"
                          >
                            <Power className="h-3 w-3" /> Disable
                          </button>
                        ) : c.status === "DISABLED" ? (
                          <button
                            onClick={() => handleAction(c.id, "ENABLE")}
                            title="Enable Key"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#15803D]/30 dark:border-[#22C55E]/30 bg-[#15803D]/10 dark:bg-[#22C55E]/10 px-2.5 py-1 text-xs font-semibold text-[#15803D] dark:text-[#22C55E]"
                          >
                            <Power className="h-3 w-3" /> Enable
                          </button>
                        ) : null}

                        {c.status !== "REVOKED" && (
                          <>
                            <button
                              onClick={() => handleAction(c.id, "ROTATE")}
                              title="Rotate Key"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-2.5 py-1 text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40"
                            >
                              <RefreshCw className="h-3 w-3" /> Rotate
                            </button>
                            <button
                              onClick={() => handleAction(c.id, "REVOKE")}
                              title="Revoke Key"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/20 dark:border-[#EF4444]/20 bg-[#DC2626]/10 dark:bg-[#EF4444]/10 px-2.5 py-1 text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:border-[#DC2626]/40"
                            >
                              <Trash2 className="h-3 w-3" /> Revoke
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#11141D] p-6 shadow-xl border border-[#E2E8F0] dark:border-[#252B3B]">
            <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">Generate API Credential</h3>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
              Create a cryptographic Bearer token to authorize automated requests from your application.
            </p>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Credential Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Production Webhook Server, Mobile App"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-3.5 py-2.5 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Environment
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => isApprovedForProduction && setCreateEnv("PRODUCTION")}
                    disabled={!isApprovedForProduction}
                    className={`rounded-lg border p-3 text-left transition ${
                      createEnv === "PRODUCTION"
                        ? "border-[#4F46E5] dark:border-[#6366F1] bg-[#4F46E5]/10 dark:bg-[#6366F1]/10 text-[#0F172A] dark:text-[#F8FAFC]"
                        : "border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#475569] dark:text-[#94A3B8]"
                    } ${!isApprovedForProduction ? "cursor-not-allowed opacity-40" : ""}`}
                  >
                    <p className="text-xs font-bold">Production</p>
                    <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">Live money &amp; dispatches</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreateEnv("SANDBOX")}
                    className={`rounded-lg border p-3 text-left transition ${
                      createEnv === "SANDBOX"
                        ? "border-[#D97706] dark:border-[#F59E0B] bg-[#D97706]/10 dark:bg-[#F59E0B]/10 text-[#0F172A] dark:text-[#F8FAFC]"
                        : "border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] text-[#475569] dark:text-[#94A3B8]"
                    }`}
                  >
                    <p className="text-xs font-bold">Sandbox (Test)</p>
                    <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">Mock responses &amp; testing</p>
                  </button>
                </div>

                {!isApprovedForProduction && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#D97706] dark:text-[#F59E0B] pt-1">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Production keys require approved access (Status: {applicationStatus}).
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#252B3B]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-[#4F46E5] dark:bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] dark:hover:bg-[#4F46E5] disabled:opacity-50"
                >
                  {creating ? <Spinner className="h-4 w-4" /> : "Authorize & Generate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Secret Shown Once Modal */}
      {newKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#11141D] p-6 shadow-xl border border-[#E2E8F0] dark:border-[#252B3B]">
            <div className="flex items-center gap-2.5 text-[#D97706] dark:text-[#F59E0B]">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                Store Your API Key Immediately
              </h3>
            </div>
            <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              This token is displayed <strong>only once</strong> for cryptographic safety. Store it in your secure environment variables.
            </p>

            <div className="mt-4 rounded-xl bg-[#090B10] p-4 border border-[#252B3B]">
              <div className="flex items-center justify-between gap-3">
                <code className="break-all font-mono text-xs font-semibold text-[#6366F1]">
                  {newKeyModal}
                </code>
                <button
                  onClick={() => copyKey(newKeyModal)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#252B3B] bg-[#11141D] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#6366F1]/40"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setNewKeyModal(null)}
                className="rounded-lg bg-[#4F46E5] dark:bg-[#6366F1] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#4338CA] dark:hover:bg-[#4F46E5]"
              >
                I Have Stored My Key Safely
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
