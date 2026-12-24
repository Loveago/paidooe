"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, Loader2, Plus, Save, Tag, Trash2 } from "lucide-react";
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

interface PriceRow {
  id: string;
  gb: string;
  price: string;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultRows(): PriceRow[] {
  return DEFAULT_GB_SIZES.map((gb) => ({
    id: makeId(),
    gb: String(gb),
    price: "",
  }));
}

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
  // Rows keyed per network: { TELECEL: [{ id, gb, price }, ...], MTN: [...] }
  const [rowsByNet, setRowsByNet] = React.useState<Record<string, PriceRow[]>>(
    (): Record<string, PriceRow[]> => {
      if (provider === "BIGWIN_TELECEL") {
        return { TELECEL: defaultRows() };
      }
      return {
        MTN: defaultRows(),
        TELECEL: defaultRows(),
        AIRTELTIGO: defaultRows(),
        AIRTELTIGO_BIGTIME: defaultRows(),
      };
    }
  );
  const [newGb, setNewGb] = React.useState("");

  const loadPrices = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/provider-pricing", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load pricing");
      const json = await res.json();
      const map: Record<string, number> = json?.manual?.[provider] || {};

      const nets =
        provider === "BIGWIN_TELECEL"
          ? ["TELECEL"]
          : GHCONNECT_NETWORKS.map((n) => n.key);

      const grouped: Record<string, PriceRow[]> = {};
      for (const n of nets) grouped[n] = [];

      const entries = Object.entries(map);
      for (const [k, v] of entries) {
        const parts = k.split(":");
        const net =
          parts.length === 2
            ? parts[0].toUpperCase()
            : provider === "BIGWIN_TELECEL"
              ? "TELECEL"
              : "MTN";
        const gbStr = parts.length === 2 ? parts[1] : parts[0];
        const gbNum = Number(gbStr);
        if (!Number.isFinite(gbNum) || gbNum <= 0) continue;
        if (!grouped[net]) grouped[net] = [];
        grouped[net].push({
          id: makeId(),
          gb: String(gbNum),
          price: String(v),
        });
      }

      for (const n of nets) {
        if (grouped[n].length === 0) {
          // If nothing saved yet for this network, start with 1–6 GB defaults
          grouped[n] = defaultRows();
        } else {
          grouped[n].sort((a, b) => Number(a.gb) - Number(b.gb));
        }
      }

      setRowsByNet(grouped);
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

  const currentRows = rowsByNet[activeNet] || [];

  const configuredCount = React.useMemo(() => {
    let count = 0;
    for (const rows of Object.values(rowsByNet)) {
      for (const r of rows) {
        if (
          r.gb.trim() !== "" &&
          Number(r.gb) > 0 &&
          r.price.trim() !== "" &&
          Number.isFinite(Number(r.price)) &&
          Number(r.price) >= 0
        ) {
          count += 1;
        }
      }
    }
    return count;
  }, [rowsByNet]);

  const updateRow = (id: string, field: "gb" | "price", value: string) => {
    setRowsByNet((prev) => ({
      ...prev,
      [activeNet]: (prev[activeNet] || []).map((r) =>
        r.id === id ? { ...r, [field]: value } : r
      ),
    }));
  };

  const deleteRow = (id: string) => {
    setRowsByNet((prev) => ({
      ...prev,
      [activeNet]: (prev[activeNet] || []).filter((r) => r.id !== id),
    }));
  };

  const handleAddSize = () => {
    const gbNum = Number(newGb);
    if (!Number.isFinite(gbNum) || gbNum <= 0) {
      toast("Enter a valid GB size (e.g. 10)", "error");
      return;
    }
    const exists = currentRows.some(
      (r) => r.gb.trim() !== "" && Math.abs(Number(r.gb) - gbNum) < 0.001
    );
    if (exists) {
      toast(`${gbNum} GB is already in the list`, "error");
      return;
    }
    setRowsByNet((prev) => {
      const next = [
        ...(prev[activeNet] || []),
        { id: makeId(), gb: String(gbNum), price: "" },
      ].sort((a, b) => Number(a.gb) - Number(b.gb));
      return { ...prev, [activeNet]: next };
    });
    setNewGb("");
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      const numericMap: Record<string, number> = {};
      for (const [net, rows] of Object.entries(rowsByNet)) {
        for (const r of rows) {
          const gbNum = Number(r.gb.trim());
          const priceStr = r.price.trim();
          if (!Number.isFinite(gbNum) || gbNum <= 0 || priceStr === "") continue;
          const priceNum = Number(priceStr);
          if (!Number.isFinite(priceNum) || priceNum < 0) continue;
          const gbKey = Number.isInteger(gbNum)
            ? String(gbNum)
            : String(Math.round(gbNum * 100) / 100);
          numericMap[`${net}:${gbKey}`] = Math.round(priceNum * 100) / 100;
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
        className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Tag className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
            {title} — Manual Cost Price List (GHS)
          </span>
          {loaded && (
            <span className="whitespace-nowrap shrink-0 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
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
                Edit any GB size or supplier cost price for{" "}
                <strong>{provider === "BIGWIN_TELECEL" ? "Telecel" : activeNet}</strong>, or remove rows you don&apos;t need. Click <strong>Save Cost Prices</strong> to apply.
              </p>

              {currentRows.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                  No GB sizes listed. Use <strong>Add GB</strong> below to add one.
                </p>
              ) : (
                <div className="space-y-2">
                  {currentRows.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-2"
                    >
                      <div className="relative w-24 shrink-0">
                        <Input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={row.gb}
                          onChange={(e) => updateRow(row.id, "gb", e.target.value)}
                          placeholder="GB"
                          aria-label="Data size in GB"
                          className="pr-8 h-8 text-xs font-mono font-bold"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                          GB
                        </span>
                      </div>

                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                          ₵
                        </span>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.price}
                          onChange={(e) => updateRow(row.id, "price", e.target.value)}
                          placeholder="0.00"
                          aria-label={`Cost price for ${row.gb} GB`}
                          className="pl-6 h-8 text-xs font-mono"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer"
                        title={`Delete ${row.gb || ""} GB row`}
                        aria-label={`Delete ${row.gb || ""} GB row`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min="0.1"
                    step="0.1"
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
