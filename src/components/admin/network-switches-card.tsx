"use client";

import * as React from "react";
import { Loader2, Signal, AlertTriangle, X } from "lucide-react";
import { useToast } from "@/components/toast";

const NETWORK_ITEMS = [
  { key: "MTN", label: "MTN", badge: "bg-[#FFCB05] text-slate-950" },
  { key: "TELECEL", label: "Telecel", badge: "bg-[#E4002B] text-white" },
  { key: "AIRTELTIGO", label: "AT iShare", badge: "bg-[#005FB8] text-white" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time", badge: "bg-[#0284C7] text-white" },
] as const;

const PRESET_REASONS = [
  "Network down",
  "Maintenance in progress",
  "Temporarily out of stock",
  "High delay — paused temporarily",
  "Provider API issue",
] as const;

export function NetworkSwitchesCard() {
  const { toast } = useToast();
  const [networks, setNetworks] = React.useState<Record<string, boolean>>({
    MTN: true,
    TELECEL: true,
    AIRTELTIGO: true,
    AIRTELTIGO_BIGTIME: true,
  });
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  // Modal state for turning a network OFF with a reason
  const [pendingOff, setPendingOff] = React.useState<{ key: string; label: string } | null>(null);
  const [selectedReason, setSelectedReason] = React.useState<string>(PRESET_REASONS[0]);
  const [customReason, setCustomReason] = React.useState<string>("");

  React.useEffect(() => {
    fetch("/api/admin/settings/networks", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.networks && typeof d.networks === "object") {
          setNetworks((prev) => ({ ...prev, ...d.networks }));
        }
        if (d?.reasons && typeof d.reasons === "object") {
          setReasons(d.reasons);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const applyToggle = async (key: string, label: string, enabled: boolean, reason?: string) => {
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/settings/networks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          network: key,
          enabled,
          reason: enabled ? undefined : reason,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || `Failed to update ${label}`, "error");
        return;
      }
      if (d?.networks) {
        setNetworks((prev) => ({ ...prev, ...d.networks }));
      }
      if (d?.reasons && typeof d.reasons === "object") {
        setReasons(d.reasons);
      }
      toast(
        enabled
          ? `${label} is now ON (accepting orders on dashboard, storefronts & API)`
          : `${label} is now OFF (${reason || "reason shown to customers"})`,
        "success"
      );
      setPendingOff(null);
      setCustomReason("");
    } catch {
      toast(`Network error updating ${label}`, "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSwitchClick = (key: string, label: string) => {
    const currentlyOn = networks[key] !== false;
    if (currentlyOn) {
      setSelectedReason(reasons[key] || PRESET_REASONS[0]);
      setCustomReason("");
      setPendingOff({ key, label });
    } else {
      void applyToggle(key, label, true);
    }
  };

  const confirmTurnOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOff) return;
    const finalReason = customReason.trim() || selectedReason.trim() || "Network down";
    void applyToggle(pendingOff.key, pendingOff.label, false, finalReason);
  };

  return (
    <>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Signal className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              Per-Network Availability Switches
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Turn any network ON or OFF site-wide. When OFF, the network stays visible on Buy Now,
              Bulk Orders, Storefronts, and the Developer API with your reason shown to users, and
              orders for it are blocked.
            </p>
          </div>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {NETWORK_ITEMS.map(({ key, label, badge }) => {
            const isOn = networks[key] !== false;
            const isBusy = busyKey === key;
            const reason = reasons[key];
            return (
              <div
                key={key}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                  isOn
                    ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                    : "border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-500/10"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${badge}`}>
                      {label}
                    </span>
                    <p
                      className={`text-[11px] font-bold ${
                        isOn
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {isOn ? "ON · Active" : "OFF · Paused"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOn}
                    disabled={loading || isBusy}
                    onClick={() => handleSwitchClick(key, label)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                      isOn ? "bg-emerald-600" : "bg-rose-500"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        isOn ? "left-5.5" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
                {!isOn && reason && (
                  <p className="text-[11px] text-rose-700/90 dark:text-rose-300/90 border-t border-rose-200/70 dark:border-rose-500/20 pt-2 line-clamp-2">
                    Reason: <span className="font-semibold">{reason}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Turn-Off Reason Modal */}
      {pendingOff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => !busyKey && setPendingOff(null)}
        >
          <form
            onSubmit={confirmTurnOff}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Turn Off {pendingOff.label}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Choose or enter a reason. Users will still see {pendingOff.label} across Buy Now,
                    Bulk Orders, Storefronts, and the API with this message.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => setPendingOff(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Quick reasons
              </p>
              <div className="flex flex-wrap gap-2">
                {PRESET_REASONS.map((preset) => {
                  const active = !customReason.trim() && selectedReason === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setSelectedReason(preset);
                        setCustomReason("");
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/60"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="network-off-reason"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Or enter a custom reason
              </label>
              <textarea
                id="network-off-reason"
                rows={2}
                maxLength={240}
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="e.g. MTN server maintenance, back shortly"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => setPendingOff(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(busyKey)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {busyKey && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Turn Off {pendingOff.label}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
