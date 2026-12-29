"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface BlacklistEntry {
  number: string;
  reason: string;
  addedBy: string;
  addedAt: string;
}

export default function BlacklistPage() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<BlacklistEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Add form
  const [numbersInput, setNumbersInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [adding, setAdding] = useState(false);

  // Selection & delete
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);

  const loadEntries = useCallback(
    async (q = search) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/mtn-verification/blacklist${q.trim() ? `?search=${encodeURIComponent(q.trim())}` : ""}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed");
        const json = await res.json();
        setEntries(Array.isArray(json.entries) ? json.entries : []);
        setTotal(Number(json.total ?? 0));
        setSelected((prev) =>
          prev.filter((n) => (json.entries || []).some((e: BlacklistEntry) => e.number === n))
        );
      } catch {
        toast("Failed to load blacklist.", "error");
      } finally {
        setLoading(false);
      }
    },
    [search, toast]
  );

  useEffect(() => {
    loadEntries("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numbersInput.trim()) return;
    setAdding(true);
    try {
      const res = await fetch("/api/admin/mtn-verification/blacklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numbers: numbersInput,
          reason: reasonInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to add numbers.", "error");
        return;
      }
      toast(
        `Added ${json.added} number(s)${json.duplicates ? `, ${json.duplicates} duplicate(s) skipped` : ""}${json.invalid ? `, ${json.invalid} invalid skipped` : ""}.`,
        json.added > 0 ? "success" : "info"
      );
      setNumbersInput("");
      setReasonInput("");
      await loadEntries(search);
    } catch {
      toast("Error adding numbers to blacklist.", "error");
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (numbers: string[]) => {
    if (numbers.length === 0) return;
    const ok = window.confirm(
      `Remove ${numbers.length} number(s) from the blacklist? They will be able to buy data again.`
    );
    if (!ok) return;
    setRemoving(true);
    try {
      const res = await fetch("/api/admin/mtn-verification/blacklist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to remove numbers.", "error");
        return;
      }
      toast(`Removed ${json.removed} number(s) from blacklist.`, "success");
      setSelected([]);
      await loadEntries(search);
    } finally {
      setRemoving(false);
    }
  };

  const allSelected = entries.length > 0 && entries.every((e) => selected.includes(e.number));

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/mtn-verification"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Number Verification
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Ban className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Global Phone Blacklist
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Blocked numbers cannot buy data anywhere — Dashboard, Buy Now, Storefront, or API — across ALL networks.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadEntries(search)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh ({total})
        </button>
      </div>

      {/* Add single or bulk */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-rose-500" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Add Number(s) to Blacklist
          </h2>
        </div>
        <div className="space-y-3">
          <textarea
            rows={3}
            value={numbersInput}
            onChange={(e) => setNumbersInput(e.target.value)}
            placeholder={"Enter one number or paste multiple (one per line, comma, or space separated)\ne.g. 0241234567\n+233501234567\n0571234567"}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder="Optional reason (e.g. Fraud / Chargeback / Abuse)"
              className="flex-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={adding || !numbersInput.trim()}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              {adding ? "Adding..." : "Add to Blacklist"}
            </button>
          </div>
        </div>
      </form>

      {/* Search & Bulk Remove */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              void loadEntries(e.target.value);
            }}
            placeholder="Search number or reason..."
            className="w-full h-10 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        {selected.length > 0 && (
          <button
            type="button"
            disabled={removing}
            onClick={() => handleRemove(selected)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Selected ({selected.length})
          </button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-14">
            <Spinner className="h-6 w-6 text-rose-600" />
          </div>
        ) : entries.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-1.5">
            <ShieldAlert className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No blacklisted numbers
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add any phone number above to block it across MTN, Telecel, and AirtelTigo everywhere on the site.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() =>
                        setSelected(allSelected ? [] : entries.map((e) => e.number))
                      }
                      className="rounded border-slate-300 text-rose-600 cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Phone Number</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Added By</th>
                  <th className="px-4 py-3">Date Added</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {entries.map((entry) => (
                  <tr key={entry.number} className="hover:bg-rose-50/30 dark:hover:bg-rose-950/10">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.includes(entry.number)}
                        onChange={() =>
                          setSelected((prev) =>
                            prev.includes(entry.number)
                              ? prev.filter((n) => n !== entry.number)
                              : [...prev, entry.number]
                          )
                        }
                        className="rounded border-slate-300 text-rose-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-rose-700 dark:text-rose-400">
                      {entry.number}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {entry.reason || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{entry.addedBy}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(entry.addedAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => handleRemove([entry.number])}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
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
