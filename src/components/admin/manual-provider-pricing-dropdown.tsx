"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, Loader2, Plus, Save, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/toast";

const DEFAULT_GB_SIZES = [1, 2, 3, 4, 5, 6];

const GHCONNECT_NETWORKS = [
  { key: "MTN", label: "MTN" },
  { key: "TELECEL", label: "Telecel" },
  { key: "AIRTELTIGO", label: "AT iShare" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT BigTime" },
];

export function ManualProviderPricingDropdown({
  provider,
  title,
  accentClass = "text-sky-600 dark:text-sky-400",
}: {
  provider: "BIGWIN_TELECEL" | "GHCONNECT";
  title: string;
  accentClass?: string;
}) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [savedOk, setSavedOk] = React.useState(false);
  const [activeNet, setActiveNet] = React.useState<string>(
    provider === "BIGWIN_TELECEL" ? "TELECEL" : "MTN"
  );
  const [prices, setPrices] = React.useState<Record<string, string>>({});
  const [customSizes, setCustomSizes] = React.useState<Record<string, number[]>>({});
  const [newGb, setNewGb] = React.useState("");

  const loadPrices = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/provider-pricing", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load pricing");
      const json = await res.json();
      const map: Record<string, number> = json?.manual?.[provider] || {};
      const strMap: Record<string, string> = {};
      const extras: Record<string, Set<number>> = {};
      for (const [k, v] of Object.entries(map)) {
        strMap[k] = String(v);
        const parts = k.split(":");
        const net = parts.length === 2 ? parts[0] : provider === "BIGWIN_TELECEL" ? "TELECEL" : "MTN";
        const gb = Number(parts.length === 2 ? parts[1] : parts[0]);
        if (Number.isFinite(gb) && gb > 0 && !DEFAULT_GB_SIZES.includes(gb)) {
          if (!extras[net]) extras[net] = new Set();
          extras[net].add(gb);
        }
      }
      setPrices(strMap);
      const extraArr: Record<string, number[]> = {};
      for (const [net, set] of Object.entries(extras)) {
        extraArr[net] = Array.from(set).sort((a, b) => a - b);
      }
      setCustomSizes(extraArr);
      setLoaded(true);
    } catch {
      toast("Failed to load manual cost prices", "error");
    } finally {
      setLoading(false);
    }
  }, [provider, toast]);

  React.useEffect(() => {
    if (open && !loaded) {
      loadPrices();
    }
  }, [open, loaded, loadPrices]);

  const sizesForNet = React.useMemo(() => {
    const merged = new Set([...DEFAULT_GB_SIZES, ...(customSizes[activeNet] || [])]);
    return Array.from(merged).sort((a, b) => a - b);
  }, [activeNet, customSizes]);

  const configuredCount = React.useMemo(() => {
    return Object.values(prices).filter((v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0).length;
  }, [prices]);

  const handleAddSize = () => {
    const gb = Number(newGb);
    if (!Number.isFinite(gb) || gb <= 0) return;
    setCustomSizes((prev) => {
      const existing = prev[activeNet] || [];
      if (DEFAULT_GB_SIZES.includes(gb) || existing.includes(gb)) return prev;
      return { ...prev, [activeNet]: [...existing, gb].sort((a, b) => a - b) };
    });
    setNewGb("");
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      const numericMap: Record<string, number> = {};
      for (const [k, v] of Object.entries(prices)) {
        const trimmed = v.trim();
        if (trimmed === "") continue;
        const num = Number(trimmed);
        if (Number.isFinite(num) && num >= 0) {
          numericMap[k] = num;
        }
      }
      const res = await fetch("/api/admin/provider-pricing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          manualProvider: provider,
          prices: numericMap,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setSavedOk(true);
      toast(`${title} cost prices saved`, "success");
      setTimeout(() => setSavedOk(false), 2500);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save prices", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Tag className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
            {title} — Manual Cost Price List (GHS)
          </span>
          {loaded && (
            <span className="rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
              {configuredCount} set
            </span>
          )}
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="border-t border-slate-200 dark:border-slate-700/80 p-4 space-y-3 bg-white dark:bg-slate-900">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading cost prices…
            </div>
          ) : (
            <>
              {provider === "GHCONNECT" && (
                <div className="flex flex-wrap gap-1.5">
                  {GHCONNECT_NETWORKS.map((net) => (
                    <button
                      key={net.key}
                      type="button"
                      onClick={() => setActiveNet(net.key)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        activeNet === net.key
                          ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300"
                      }`}
                    >
                      {net.label}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Enter your supplier cost price per GB for{" "}
                <strong>{provider === "BIGWIN_TELECEL" ? "Telecel" : activeNet}</strong>. Used automatically on the Profit page.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {sizesForNet.map((gb) => {
                  const key = `${activeNet}:${gb}`;
                  return (
                    <div key={key} className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {gb} GB
                      </label>
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                          ₵
                        </span>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={prices[key] ?? ""}
                          onChange={(e) =>
                            setPrices((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder="0.00"
                          className="pl-5 h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={newGb}
                    onChange={(e) => setNewGb(e.target.value)}
                    placeholder="Custom GB"
                    className="h-8 w-28 text-xs"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSize();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddSize}
                    className="h-8 text-xs cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add GB
                  </Button>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  disabled={saving}
                  className="h-8 text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Saving…
                    </>
                  ) : savedOk ? (
                    "Saved ✓"
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 mr-1" /> Save Cost Prices
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
