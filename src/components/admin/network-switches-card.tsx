"use client";

import * as React from "react";
import { Loader2, Signal } from "lucide-react";
import { useToast } from "@/components/toast";

const NETWORK_ITEMS = [
  { key: "MTN", label: "MTN", badge: "bg-[#FFCB05] text-slate-950" },
  { key: "TELECEL", label: "Telecel", badge: "bg-[#E4002B] text-white" },
  { key: "AIRTELTIGO", label: "AT iShare", badge: "bg-[#005FB8] text-white" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time", badge: "bg-[#0284C7] text-white" },
] as const;

export function NetworkSwitchesCard() {
  const { toast } = useToast();
  const [networks, setNetworks] = React.useState<Record<string, boolean>>({
    MTN: true,
    TELECEL: true,
    AIRTELTIGO: true,
    AIRTELTIGO_BIGTIME: true,
  });
  const [loading, setLoading] = React.useState(true);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch("/api/admin/settings/networks", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.networks && typeof d.networks === "object") {
          setNetworks((prev) => ({ ...prev, ...d.networks }));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = async (key: string, label: string) => {
    const nextEnabled = networks[key] === false;
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/settings/networks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network: key, enabled: nextEnabled }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || `Failed to update ${label}`, "error");
        return;
      }
      if (d?.networks) {
        setNetworks((prev) => ({ ...prev, ...d.networks }));
      }
      toast(
        nextEnabled
          ? `${label} is now ON (visible on dashboard, storefronts & API)`
          : `${label} is now OFF (hidden from dashboard, storefronts & API)`,
        "success"
      );
    } catch {
      toast(`Network error updating ${label}`, "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Signal className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            Per-Network Availability Switches
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Turn any network ON or OFF site-wide. When OFF, it is hidden from the user dashboard,
            storefronts, and Developer API, and orders for it are blocked.
          </p>
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {NETWORK_ITEMS.map(({ key, label, badge }) => {
          const isOn = networks[key] !== false;
          const isBusy = busyKey === key;
          return (
            <div
              key={key}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                isOn
                  ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                  : "border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-500/10"
              }`}
            >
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
                  {isOn ? "ON · Visible" : "OFF · Hidden"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isOn}
                disabled={loading || isBusy}
                onClick={() => void toggle(key, label)}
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
          );
        })}
      </div>
    </div>
  );
}
