"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Globe, Search, ShieldCheck, UserPlus, Users, X } from "lucide-react";

interface MiniUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
}

export function WithdrawalBypassCard({
  bypassAll,
  bypassUserIdsJson,
  onChange,
  title = "Bypass Minimum Withdrawal (Withdraw Less)",
  description,
  globalHint,
  emptyHint = "No users bypassed yet. Normal minimum withdrawal rules apply to everyone.",
  searchPlaceholder = "Search user by name, email, or phone to allow bypass...",
  variant = "emerald",
  onSetGlobal,
  onSetUserIds,
}: {
  bypassAll: boolean;
  bypassUserIdsJson: string;
  onChange?: (patch: {
    storefront_min_withdrawal_bypass_all?: string;
    storefront_min_withdrawal_bypass_user_ids?: string;
  }) => void;
  title?: string;
  description?: React.ReactNode;
  globalHint?: string;
  emptyHint?: string;
  searchPlaceholder?: string;
  variant?: "emerald" | "amber";
  onSetGlobal?: (nextVal: string) => void;
  onSetUserIds?: (nextJson: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<MiniUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [knownUsers, setKnownUsers] = useState<Record<string, MiniUser>>({});

  const selectedIds = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(bypassUserIdsJson || "[]");
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  }, [bypassUserIdsJson]);

  // Preload user labels for already-saved bypass IDs (exact lookup, never limited to first 200)
  useEffect(() => {
    const missing = selectedIds.filter((id) => !knownUsers[id]);
    if (missing.length === 0) return;
    fetch(`/api/admin/users?ids=${encodeURIComponent(missing.join(","))}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!Array.isArray(json?.data)) return;
        const map: Record<string, MiniUser> = {};
        for (const u of json.data) {
          map[u.id] = { id: u.id, name: u.name || u.email, email: u.email, phone: u.phone };
        }
        setKnownUsers((prev) => ({ ...prev, ...map }));
      })
      .catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds.join(",")]);

  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/admin/users?q=${encodeURIComponent(q)}&pageSize=8`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (Array.isArray(json?.data)) {
            setResults(
              json.data.map((u: MiniUser) => ({
                id: u.id,
                name: u.name || u.email,
                email: u.email,
                phone: u.phone,
              }))
            );
          }
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const setGlobal = (val: "true" | "false") => {
    if (onSetGlobal) onSetGlobal(val);
    else onChange?.({ storefront_min_withdrawal_bypass_all: val });
  };

  const setUserIds = (json: string) => {
    if (onSetUserIds) onSetUserIds(json);
    else onChange?.({ storefront_min_withdrawal_bypass_user_ids: json });
  };

  const addUser = (u: MiniUser) => {
    if (selectedIds.includes(u.id)) return;
    const next = [...selectedIds, u.id];
    setKnownUsers((prev) => ({ ...prev, [u.id]: u }));
    setUserIds(JSON.stringify(next));
    setSearch("");
    setResults([]);
  };

  const removeUser = (id: string) => {
    const next = selectedIds.filter((x) => x !== id);
    setUserIds(JSON.stringify(next));
  };

  const isAmber = variant === "amber";

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isAmber
          ? "border-amber-200/80 bg-amber-50/40 dark:border-amber-800/60 dark:bg-amber-950/20"
          : "border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-800/60 dark:bg-emerald-950/20"
      }`}
    >
      <div className="space-y-1">
        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <ShieldCheck
            className={`h-3.5 w-3.5 ${
              isAmber ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
            }`}
          />
          {title}
        </h4>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {description ?? (
            <>
              Allow either <strong>selected users</strong> or <strong>everyone globally</strong> to withdraw below the minimum MoMo withdrawal (and compulsory percentage), down to GHS 1.00 (above fee).
            </>
          )}
        </p>
      </div>

      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setGlobal("false")}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
            !bypassAll
              ? isAmber
                ? "border-amber-600 bg-amber-600 text-white"
                : "border-emerald-600 bg-emerald-600 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Selected Users ({selectedIds.length})
        </button>
        <button
          type="button"
          onClick={() => setGlobal("true")}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
            bypassAll
              ? isAmber
                ? "border-amber-600 bg-amber-600 text-white"
                : "border-emerald-600 bg-emerald-600 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          All Users (Global)
        </button>
      </div>

      {bypassAll ? (
        <p
          className={`rounded-lg border bg-white/80 px-3 py-2 text-[11px] font-semibold dark:bg-slate-900/60 ${
            isAmber
              ? "border-amber-300/70 text-amber-800 dark:border-amber-700/60 dark:text-amber-300"
              : "border-emerald-300/70 text-emerald-800 dark:border-emerald-700/60 dark:text-emerald-300"
          }`}
        >
          {globalHint ??
            "Global bypass is ON — every user can withdraw below the minimum withdrawal (minimum GHS 1.00, above fee). Remember to click Save Settings."}
        </p>
      ) : (
        <div className="space-y-2.5">
          {/* Search input */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {(results.length > 0 || searching) && search.trim() && (
              <div className="absolute left-0 right-0 top-10 z-30 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden dark:border-slate-700 dark:bg-slate-900">
                {searching && (
                  <p className="px-3 py-2 text-[11px] text-slate-400">Searching users...</p>
                )}
                {!searching &&
                  results.map((u) => {
                    const already = selectedIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={already}
                        onClick={() => addUser(u)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 disabled:opacity-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {u.email}
                            {u.phone ? ` · ${u.phone}` : ""}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 shrink-0">
                          {already ? "Added" : <><UserPlus className="h-3 w-3" /> Add</>}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Selected users chips */}
          {selectedIds.length === 0 ? (
            <p className="text-[11px] text-slate-400">{emptyHint}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selectedIds.map((id) => {
                const u = knownUsers[id];
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:border-emerald-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <span className="truncate max-w-[180px]">
                      {u ? `${u.name} (${u.email})` : id}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeUser(id)}
                      aria-label="Remove bypass user"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
