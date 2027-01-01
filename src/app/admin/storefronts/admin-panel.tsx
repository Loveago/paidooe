"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cleanDomain, buildStorefrontUrl } from "@/lib/storefront-utils";
import { useToast } from "@/components/toast";
import { Store, Wallet, Banknote, Search, ExternalLink, Pencil, Trash2, Play, Lock, Unlock } from "lucide-react";
import { EditStorefrontModal } from "@/components/admin/edit-storefront-modal";

interface StorefrontRow {
  id: string;
  userId: string;
  slug: string;
  name: string;
  status: string;
  isActive?: boolean;
  pauseLocked?: boolean;
  owner: string;
  availableBalance?: number;
  pendingBalance?: number;
  totalOrders?: number;
}
interface Candidate {
  id: string;
  label: string;
  name?: string;
  email?: string;
  username?: string | null;
  phone?: string | null;
  storeSlug?: string | null;
  storeStatus?: string | null;
}
interface WithdrawalRow {
  id: string;
  owner: string;
  amount: number; // GHS
  fee?: number;
  netAmount?: number;
  network: string;
  momoNumber: string;
  accountName: string;
  reference: string;
  status?: string;
  adminNote?: string | null;
  requestedAt?: string;
}
interface ApplicationRow {
  id: string;
  userId: string;
  name: string;
  slug: string;
  phone?: string | null;
  whatsappGroupLink?: string | null;
  owner: string;
  status: string;
  rejectionNote: string | null;
  requestedAt: string;
}

export function AdminStorefrontPanel({
  storefronts,
  candidates,
  pendingWithdrawals,
  recentWithdrawals = [],
  applications,
  initialStorefrontEnabled = true,
  initialAutoApprove = false,
}: {
  storefronts: StorefrontRow[];
  candidates: Candidate[];
  pendingWithdrawals: WithdrawalRow[];
  recentWithdrawals?: WithdrawalRow[];
  applications: ApplicationRow[];
  initialStorefrontEnabled?: boolean;
  initialAutoApprove?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState<"storefronts" | "balances" | "withdrawals">("storefronts");
  const [balanceSearch, setBalanceSearch] = React.useState("");
  const storefrontDomain = cleanDomain(process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN, "localhost:3000");
  const [storefrontsActive, setStorefrontsActive] = React.useState(initialStorefrontEnabled);
  const [togglingMaster, setTogglingMaster] = React.useState(false);
  const [autoApprove, setAutoApprove] = React.useState(initialAutoApprove);
  const [togglingAutoApprove, setTogglingAutoApprove] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<
    "ALL" | "ENABLED" | "PAUSED" | "SUSPENDED" | "PENDING" | "REJECTED" | "NOT_ENABLED"
  >("ALL");
  const [storeSearch, setStoreSearch] = React.useState("");
  const [selectedStoreIds, setSelectedStoreIds] = React.useState<Set<string>>(new Set());
  const [bulkStoreBusy, setBulkStoreBusy] = React.useState(false);
  const [editingStorefrontId, setEditingStorefrontId] = React.useState<string | null>(null);
  const [editingStorefrontTab, setEditingStorefrontTab] = React.useState<"details" | "packages">("details");

  const statusCounts = React.useMemo(() => {
    const counts = {
      ALL: storefronts.length,
      ENABLED: 0,
      PAUSED: 0,
      SUSPENDED: 0,
      PENDING: 0,
      REJECTED: 0,
      NOT_ENABLED: 0,
    };
    for (const s of storefronts) {
      if (s.status === "ENABLED") {
        if (s.isActive === false) counts.PAUSED += 1;
        else counts.ENABLED += 1;
      } else if (s.status === "SUSPENDED") counts.SUSPENDED += 1;
      else if (s.status === "PENDING") counts.PENDING += 1;
      else if (s.status === "REJECTED") counts.REJECTED += 1;
      else if (s.status === "NOT_ENABLED") counts.NOT_ENABLED += 1;
    }
    return counts;
  }, [storefronts]);

  const [storeSort, setStoreSort] = React.useState<
    "default" | "available_desc" | "available_asc" | "pending_desc" | "pending_asc"
  >("default");

  const filteredStorefronts = React.useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    const list = storefronts.filter((s) => {
      if (statusFilter === "ENABLED" && !(s.status === "ENABLED" && s.isActive !== false)) return false;
      if (statusFilter === "PAUSED" && !(s.status === "ENABLED" && s.isActive === false)) return false;
      if (statusFilter === "SUSPENDED" && s.status !== "SUSPENDED") return false;
      if (statusFilter === "PENDING" && s.status !== "PENDING") return false;
      if (statusFilter === "REJECTED" && s.status !== "REJECTED") return false;
      if (statusFilter === "NOT_ENABLED" && s.status !== "NOT_ENABLED") return false;
      if (q) {
        const hay = `${s.name} ${s.slug} ${s.owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (storeSort === "available_desc") {
      return [...list].sort((a, b) => (b.availableBalance ?? 0) - (a.availableBalance ?? 0));
    }
    if (storeSort === "available_asc") {
      return [...list].sort((a, b) => (a.availableBalance ?? 0) - (b.availableBalance ?? 0));
    }
    if (storeSort === "pending_desc") {
      return [...list].sort((a, b) => (b.pendingBalance ?? 0) - (a.pendingBalance ?? 0));
    }
    if (storeSort === "pending_asc") {
      return [...list].sort((a, b) => (a.pendingBalance ?? 0) - (b.pendingBalance ?? 0));
    }
    return list;
  }, [storefronts, statusFilter, storeSearch, storeSort]);

  const allVisibleSelected =
    filteredStorefronts.length > 0 &&
    filteredStorefronts.every((s) => selectedStoreIds.has(s.id));

  const toggleSelectStore = (id: string) => {
    setSelectedStoreIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllStores = () => {
    if (allVisibleSelected) {
      setSelectedStoreIds((prev) => {
        const next = new Set(prev);
        for (const s of filteredStorefronts) next.delete(s.id);
        return next;
      });
    } else {
      setSelectedStoreIds((prev) => {
        const next = new Set(prev);
        for (const s of filteredStorefronts) next.add(s.id);
        return next;
      });
    }
  };

  const runSinglePauseAction = async (
    storeId: string,
    action: "UNPAUSE_LOCK" | "ALLOW_PAUSE"
  ) => {
    setBulkStoreBusy(true);
    try {
      const res = await fetch("/api/admin/storefronts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [storeId], action }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || "Failed to update storefront pause state", "error");
        return;
      }
      toast(
        action === "UNPAUSE_LOCK"
          ? "Storefront unpaused! Owner can no longer pause it on their own."
          : "Owner granted access to pause their storefront again.",
        "success"
      );
      router.refresh();
    } catch {
      toast("Network error updating storefront", "error");
    } finally {
      setBulkStoreBusy(false);
    }
  };

  const runBulkStoreAction = async (
    action: "SUSPEND" | "REACTIVATE" | "REMOVE" | "UNPAUSE_LOCK" | "ALLOW_PAUSE"
  ) => {
    const ids = Array.from(selectedStoreIds);
    if (ids.length === 0) return;
    if (action === "REMOVE") {
      const ok = window.confirm(
        `Are you sure you want to permanently remove ${ids.length} storefront(s)? This deletes the storefront records, products, and reviews.`
      );
      if (!ok) return;
    }
    setBulkStoreBusy(true);
    try {
      const res = await fetch("/api/admin/storefronts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, action }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || `Bulk ${action.toLowerCase()} failed`, "error");
        return;
      }
      const label =
        action === "SUSPEND"
          ? "suspended"
          : action === "REACTIVATE"
          ? "re-enabled"
          : action === "UNPAUSE_LOCK"
          ? "unpaused & pause-locked"
          : action === "ALLOW_PAUSE"
          ? "granted pause access"
          : "removed";
      toast(`${d.count ?? ids.length} storefront(s) ${label}.`, "success");
      setSelectedStoreIds(new Set());
      router.refresh();
    } catch {
      toast("Network error running bulk action", "error");
    } finally {
      setBulkStoreBusy(false);
    }
  };
  const [userId, setUserId] = React.useState("");
  const [userQuery, setUserQuery] = React.useState("");
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [selectedCandidate, setSelectedCandidate] = React.useState<Candidate | null>(null);
  const [slug, setSlug] = React.useState("");
  const pickerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const filteredCandidates = React.useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return candidates.slice(0, 15);
    return candidates
      .filter((c) =>
        [c.name, c.email, c.username, c.phone, c.storeSlug, c.label]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      )
      .slice(0, 20);
  }, [candidates, userQuery]);

  const pickCandidate = (c: Candidate) => {
    setSelectedCandidate(c);
    setUserId(c.id);
    setUserQuery(`${c.name || c.label}${c.email ? ` (${c.email})` : ""}`);
    setSlug(c.storeSlug || "");
    setDropdownOpen(false);
  };
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [approveSlugs, setApproveSlugs] = React.useState<Record<string, string>>({});
  const [msg, setMsgState] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const setMsg = React.useCallback(
    (next: { kind: "ok" | "err"; text: string } | null) => {
      setMsgState(next);
      if (next) toast(next.text, next.kind === "ok" ? "success" : "error");
    },
    [toast]
  );
  const [busy, setBusy] = React.useState(false);
  const [approvingAppId, setApprovingAppId] = React.useState<string | null>(null);
  const [bulkApproving, setBulkApproving] = React.useState(false);
  const [selectedAppIds, setSelectedAppIds] = React.useState<Set<string>>(new Set());

  const [appFilter, setAppFilter] = React.useState<"ALL" | "PENDING" | "REJECTED">("ALL");
  const [appSort, setAppSort] = React.useState<"default" | "oldest" | "newest">("default");

  const pendingApps = React.useMemo(
    () => applications.filter((a) => a.status === "PENDING"),
    [applications]
  );
  const allPendingSelected =
    pendingApps.length > 0 && pendingApps.every((a) => selectedAppIds.has(a.id));

  const toggleAppSelection = (id: string) => {
    setSelectedAppIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedAppIds(new Set());
    } else {
      setSelectedAppIds(new Set(pendingApps.map((a) => a.id)));
    }
  };

  async function approveSingleApp(a: ApplicationRow) {
    setApprovingAppId(a.id);
    toast(`Approving ${a.name}…`, "info");
    try {
      const ok = await call(
        "/api/admin/storefronts",
        { userId: a.userId, action: "APPROVE", slug: approveSlugs[a.id] ?? a.slug },
        `Approved ${a.name} — store is live.`
      );
      if (ok) {
        setSelectedAppIds((prev) => {
          const next = new Set(prev);
          next.delete(a.id);
          return next;
        });
      }
    } finally {
      setApprovingAppId(null);
    }
  }

  async function bulkApproveApps(targets: ApplicationRow[]) {
    if (targets.length === 0) return;
    setBulkApproving(true);
    setBusy(true);
    setMsgState(null);
    toast(`Approving ${targets.length} storefront${targets.length === 1 ? "" : "s"}…`, "info");
    let okCount = 0;
    const errors: string[] = [];
    try {
      for (const a of targets) {
        try {
          const res = await fetch("/api/admin/storefronts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: a.userId,
              action: "APPROVE",
              slug: approveSlugs[a.id] ?? a.slug,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            errors.push(`${a.name}: ${data?.error || "failed"}`);
          } else {
            okCount += 1;
          }
        } catch {
          errors.push(`${a.name}: network error`);
        }
      }
      setSelectedAppIds(new Set());
      if (errors.length === 0) {
        setMsg({
          kind: "ok",
          text: `Approved ${okCount} storefront${okCount === 1 ? "" : "s"} — stores are live.`,
        });
      } else if (okCount > 0) {
        setMsg({
          kind: "ok",
          text: `Approved ${okCount} storefront${okCount === 1 ? "" : "s"}. ${errors.length} failed: ${errors.join("; ")}`,
        });
      } else {
        setMsg({
          kind: "err",
          text: `Bulk approve failed: ${errors.join("; ")}`,
        });
      }
      router.refresh();
    } finally {
      setBulkApproving(false);
      setBusy(false);
    }
  }

  const totalAvailableBalance = React.useMemo(
    () => storefronts.reduce((sum, s) => sum + (s.availableBalance ?? 0), 0),
    [storefronts]
  );
  const totalPendingBalance = React.useMemo(
    () => storefronts.reduce((sum, s) => sum + (s.pendingBalance ?? 0), 0),
    [storefronts]
  );
  const activeStorefrontsCount = React.useMemo(
    () => storefronts.filter((s) => s.status === "ENABLED").length,
    [storefronts]
  );
  const [balanceSort, setBalanceSort] = React.useState<
    "available_desc" | "available_asc" | "pending_desc" | "pending_asc"
  >("available_desc");

  const filteredBalances = React.useMemo(() => {
    const q = balanceSearch.trim().toLowerCase();
    const list = q
      ? storefronts.filter((s) =>
          [s.name, s.slug, s.owner, s.status].some((v) => v.toLowerCase().includes(q))
        )
      : [...storefronts];
    if (balanceSort === "available_asc") {
      return list.sort((a, b) => (a.availableBalance ?? 0) - (b.availableBalance ?? 0));
    }
    if (balanceSort === "pending_desc") {
      return list.sort((a, b) => (b.pendingBalance ?? 0) - (a.pendingBalance ?? 0));
    }
    if (balanceSort === "pending_asc") {
      return list.sort((a, b) => (a.pendingBalance ?? 0) - (b.pendingBalance ?? 0));
    }
    return list.sort((a, b) => (b.availableBalance ?? 0) - (a.availableBalance ?? 0));
  }, [storefronts, balanceSearch, balanceSort]);

  async function toggleMasterStorefronts() {
    setTogglingMaster(true);
    setMsg(null);
    try {
      const nextVal = !storefrontsActive;
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storefront_feature_enabled: nextVal ? "true" : "false" }),
      });
      if (!res.ok) throw new Error("Failed to update master storefront status");
      setStorefrontsActive(nextVal);
      setMsg({
        kind: "ok",
        text: nextVal
          ? "All storefronts have been enabled successfully."
          : "All storefronts have been disabled (maintenance mode active).",
      });
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed to update storefronts" });
    } finally {
      setTogglingMaster(false);
    }
  }

  async function toggleAutoApprove() {
    setTogglingAutoApprove(true);
    setMsg(null);
    try {
      const nextVal = !autoApprove;
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storefront_auto_approve: nextVal ? "true" : "false" }),
      });
      if (!res.ok) throw new Error("Failed to update auto-approve setting");
      setAutoApprove(nextVal);
      const text = nextVal
        ? "Auto-approve enabled — new storefront requests will be approved immediately."
        : "Auto-approve disabled — new storefront requests require manual admin approval.";
      toast(text, "success");
      setMsg({ kind: "ok", text });
      router.refresh();
    } catch (e) {
      const text = e instanceof Error ? e.message : "Failed to update auto-approve setting";
      toast(text, "error");
      setMsg({ kind: "err", text });
    } finally {
      setTogglingAutoApprove(false);
    }
  }

  async function call(url: string, body: unknown, okText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action failed");
      setMsg({ kind: "ok", text: okText });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Action failed" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function enable(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) {
      setMsg({ kind: "err", text: "Search and select a customer first." });
      return;
    }
    const ok = await call(
      "/api/admin/storefronts",
      { userId, action: "ENABLE", slug: slug || undefined },
      selectedCandidate?.storeSlug ? "Storefront re-enabled." : "Storefront enabled."
    );
    if (ok) {
      setSlug("");
      setUserId("");
      setUserQuery("");
      setSelectedCandidate(null);
    }
  }

  async function setStatus(sf: StorefrontRow, action: "SUSPEND" | "REVOKE" | "REACTIVATE") {
    await call(
      "/api/admin/storefronts",
      { userId: sf.userId, action },
      `Storefront ${
        action === "SUSPEND"
          ? "suspended"
          : action === "REACTIVATE"
          ? "re-enabled"
          : "revoked"
      }.`
    );
  }

  async function reviewWithdrawal(id: string, action: "APPROVE" | "REJECT") {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/storefront/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, adminNote: notes[id] ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action failed");
      setMsg({ kind: "ok", text: `Withdrawal ${action === "APPROVE" ? "approved — wallet debited" : "rejected"}.` });
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Action failed" });
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-100 dark:placeholder:text-slate-500";

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Available</p>
          <p className="mt-1 font-mono text-xl font-black text-emerald-600 dark:text-emerald-400">
            GHS {totalAvailableBalance.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pending Clearance</p>
          <p className="mt-1 font-mono text-xl font-black text-amber-600 dark:text-amber-400">
            GHS {totalPendingBalance.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Stores</p>
          <p className="mt-1 font-mono text-xl font-black text-slate-900 dark:text-white">
            {activeStorefrontsCount} <span className="text-xs font-normal text-slate-400">/ {storefronts.length}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pending Withdrawals</p>
          <p className="mt-1 font-mono text-xl font-black text-indigo-600 dark:text-indigo-400">
            {pendingWithdrawals.length}
          </p>
        </div>
      </div>

      {/* Sub-Tabs: Storefronts | Balances | Withdrawals */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {(
          [
            { id: "storefronts", label: "Storefronts", icon: Store, count: storefronts.length },
            { id: "balances", label: "Balances", icon: Wallet, count: storefronts.length },
            { id: "withdrawals", label: "Withdrawals", icon: Banknote, count: pendingWithdrawals.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? "bg-brand-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#11141D] dark:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : tab.id === "withdrawals" && tab.count > 0
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                      : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === "balances" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={balanceSearch}
                onChange={(e) => setBalanceSearch(e.target.value)}
                placeholder="Search store, slug, owner..."
                className={`${inputCls} pl-9`}
              />
            </div>
            <select
              value={balanceSort}
              onChange={(e) => setBalanceSort(e.target.value as typeof balanceSort)}
              aria-label="Sort balances"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-[#11141D] dark:text-slate-200"
            >
              <option value="available_desc">Available: High → Low</option>
              <option value="available_asc">Available: Low → High</option>
              <option value="pending_desc">Pending Clearance: High → Low</option>
              <option value="pending_asc">Pending Clearance: Low → High</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11141D]">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-white/5">
                <tr>
                  <th className="px-4 py-2.5">Storefront</th>
                  <th className="px-4 py-2.5">Owner</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setBalanceSort((prev) =>
                          prev === "available_desc" ? "available_asc" : "available_desc"
                        )
                      }
                      className="inline-flex items-center gap-1 uppercase hover:text-violet-600 dark:hover:text-violet-400 cursor-pointer"
                    >
                      <span>Available Balance</span>
                      {balanceSort === "available_desc" ? "↓" : balanceSort === "available_asc" ? "↑" : ""}
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setBalanceSort((prev) =>
                          prev === "pending_desc" ? "pending_asc" : "pending_desc"
                        )
                      }
                      className="inline-flex items-center gap-1 uppercase hover:text-violet-600 dark:hover:text-violet-400 cursor-pointer"
                    >
                      <span>Pending Clearance</span>
                      {balanceSort === "pending_desc" ? "↓" : balanceSort === "pending_asc" ? "↑" : ""}
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                </tr>
              </thead>
              <tbody>
                {filteredBalances.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching storefronts found.
                    </td>
                  </tr>
                )}
                {filteredBalances.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-4 py-2.5">
                      <a
                        href={buildStorefrontUrl(s.slug, storefrontDomain)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-violet-600 hover:underline dark:text-violet-400"
                      >
                        <span>{s.name}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="font-mono text-[11px] text-slate-400">/{s.slug}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">{s.owner}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          s.status === "ENABLED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : s.status === "SUSPENDED"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                              : s.status === "REJECTED"
                                ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                                : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      GHS {(s.availableBalance ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                      GHS {(s.pendingBalance ?? 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {s.totalOrders ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "withdrawals" && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Pending Withdrawals ({pendingWithdrawals.length})
              </h2>
              <a
                href="/admin/storefronts/withdrawals"
                className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
              >
                Open Dedicated Withdrawals Page →
              </a>
            </div>
            <div className="space-y-3">
              {pendingWithdrawals.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
                  No withdrawal requests awaiting review.
                </p>
              )}
              {pendingWithdrawals.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white font-mono">
                        GHS {w.amount.toFixed(2)}{" "}
                        {w.netAmount != null && w.fee != null && w.fee > 0 && (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            (Net: GHS {w.netAmount.toFixed(2)} · Fee: GHS {w.fee.toFixed(2)})
                          </span>
                        )}
                        {" · "}
                        {w.network} {w.momoNumber}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {w.owner} · {w.accountName} · Ref {w.reference}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={notes[w.id] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [w.id]: e.target.value }))}
                        placeholder="Note (optional)"
                        className="h-9 w-44 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => reviewWithdrawal(w.id, "APPROVE")}
                        disabled={busy}
                        className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        Approve &amp; Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewWithdrawal(w.id, "REJECT")}
                        disabled={busy}
                        className="h-9 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {recentWithdrawals.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Recent Withdrawal History ({recentWithdrawals.length})
              </h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11141D]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-white/5">
                    <tr>
                      <th className="px-4 py-2">Ref</th>
                      <th className="px-4 py-2">Reseller</th>
                      <th className="px-4 py-2">MoMo</th>
                      <th className="px-4 py-2 text-right">Amount</th>
                      <th className="px-4 py-2 text-right">Net Payout</th>
                      <th className="px-4 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentWithdrawals.map((w) => (
                      <tr key={w.id} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="px-4 py-2 font-mono">{w.reference}</td>
                        <td className="px-4 py-2">{w.owner}</td>
                        <td className="px-4 py-2 font-mono">
                          {w.network} {w.momoNumber}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-semibold">
                          GHS {w.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          GHS {(w.netAmount ?? w.amount).toFixed(2)}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              w.status === "APPROVED"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                            }`}
                          >
                            {w.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === "storefronts" && (
      <div className="space-y-6">
      {msg && (
        <p className={`rounded-lg px-3 py-2 text-sm ${msg.kind === "ok" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"}`}>
          {msg.text}
        </p>
      )}

      {/* Master Storefront Killswitch Card */}
      <div className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 transition ${
        storefrontsActive
          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/20 dark:bg-emerald-500/5"
          : "border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
      }`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${storefrontsActive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Master Storefront Status: {storefrontsActive ? "All Storefronts Active" : "All Storefronts Disabled"}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {storefrontsActive
              ? "All customer-facing storefronts are operational and accepting orders."
              : "All customer storefront links are currently disabled and show maintenance mode."}
          </p>
        </div>
        <button
          type="button"
          disabled={busy || togglingMaster}
          onClick={toggleMasterStorefronts}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition shadow-sm ${
            storefrontsActive
              ? "bg-amber-600 text-white hover:bg-amber-700"
              : "bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
        >
          {togglingMaster ? "Updating…" : storefrontsActive ? "Disable All Storefronts" : "Enable All Storefronts"}
        </button>
      </div>

      {/* Auto-Approve Storefront Requests Card */}
      <div className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 transition ${
        autoApprove
          ? "border-indigo-200 bg-indigo-50/50 dark:border-indigo-500/20 dark:bg-indigo-500/5"
          : "border-slate-200 bg-slate-50/70 dark:border-slate-700/60 dark:bg-slate-800/40"
      }`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${autoApprove ? "bg-indigo-500 animate-pulse" : "bg-slate-400"}`} />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Auto-Approve Storefront Requests: {autoApprove ? "ON" : "OFF (Manual Review)"}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {autoApprove
              ? "New storefront applications are automatically approved, synced, and activated immediately."
              : "New storefront applications wait in the Pending list for manual admin approval."}
          </p>
        </div>
        <button
          type="button"
          disabled={busy || togglingAutoApprove}
          onClick={toggleAutoApprove}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition shadow-sm ${
            autoApprove
              ? "bg-slate-700 text-white hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500"
              : "bg-indigo-600 text-white hover:bg-indigo-700"
          }`}
        >
          {togglingAutoApprove ? "Updating…" : autoApprove ? "Turn Off Auto-Approve" : "Turn On Auto-Approve"}
        </button>
      </div>

      {/* Store applications (user-submitted) */}
      <section>
        {(() => {
          const rejectedApps = applications.filter((a) => a.status === "REJECTED");
          const appRank: Record<string, number> = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
          const sortedApps = [...applications].sort((a, b) => {
            const rankA = appRank[a.status] ?? 99;
            const rankB = appRank[b.status] ?? 99;
            if (rankA !== rankB) return rankA - rankB;
            const tA = new Date(a.requestedAt).getTime();
            const tB = new Date(b.requestedAt).getTime();
            if (appSort === "oldest") return tA - tB;
            if (appSort === "newest") return tB - tA;
            return a.status === "PENDING" ? tA - tB : tB - tA;
          });
          const visibleApps =
            appFilter === "ALL"
              ? sortedApps
              : sortedApps.filter((a) => a.status === appFilter);

          return (
            <>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Store applications ({pendingApps.length} pending)
                  </h2>
                  {applications.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "ALL", label: "All", count: applications.length },
                          { id: "PENDING", label: "Pending", count: pendingApps.length },
                          { id: "REJECTED", label: "Rejected", count: rejectedApps.length },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setAppFilter(f.id)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                            appFilter === f.id
                              ? f.id === "PENDING"
                                ? "bg-sky-600 text-white"
                                : f.id === "REJECTED"
                                ? "bg-red-600 text-white"
                                : "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {f.label} ({f.count})
                        </button>
                      ))}
                      <select
                        value={appSort}
                        onChange={(e) => setAppSort(e.target.value as "default" | "oldest" | "newest")}
                        className="h-7 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                        title="Sort store applications"
                      >
                        <option value="default">Sort: Default (Pending oldest)</option>
                        <option value="oldest">Oldest → Newest</option>
                        <option value="newest">Newest → Oldest</option>
                      </select>
                    </div>
                  )}
                  {pendingApps.length > 0 && appFilter !== "REJECTED" && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        onChange={toggleSelectAllPending}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
                      />
                      Select all
                    </label>
                  )}
                </div>
                {pendingApps.length > 0 && appFilter !== "REJECTED" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAppIds.size > 0 && (
                      <button
                        type="button"
                        disabled={busy || bulkApproving}
                        onClick={() =>
                          bulkApproveApps(pendingApps.filter((a) => selectedAppIds.has(a.id)))
                        }
                        className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        {bulkApproving
                          ? "Approving…"
                          : `Approve Selected (${selectedAppIds.size})`}
                      </button>
                    )}
                    {pendingApps.length > 1 && selectedAppIds.size === 0 && (
                      <button
                        type="button"
                        disabled={busy || bulkApproving}
                        onClick={() => bulkApproveApps(pendingApps)}
                        className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        {bulkApproving
                          ? "Approving…"
                          : `Approve All (${pendingApps.length})`}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {visibleApps.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
                    {applications.length === 0
                      ? "No store applications yet. Users apply from their dashboard with a store name."
                      : `No ${appFilter.toLowerCase()} store applications.`}
                  </p>
                )}
                {visibleApps.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-4 ${
                      a.status === "REJECTED"
                        ? "border-red-200/70 bg-red-50/30 dark:border-red-500/20 dark:bg-red-500/5"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11141D]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-3">
                        {a.status === "PENDING" && (
                          <input
                            type="checkbox"
                            checked={selectedAppIds.has(a.id)}
                            onChange={() => toggleAppSelection(a.id)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600 cursor-pointer"
                            aria-label={`Select ${a.name}`}
                          />
                        )}
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {a.name}
                            <span
                              className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${
                                a.status === "PENDING"
                                  ? "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                                  : "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                              }`}
                            >
                              {a.status === "PENDING" ? "Under review" : "Rejected"}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {a.owner} · applied {a.requestedAt}
                            {a.rejectionNote ? ` · last note: “${a.rejectionNote}”` : ""}
                          </p>
                          {(a.phone || a.whatsappGroupLink) && (
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                              {a.phone && (
                                <span className="text-slate-600 dark:text-slate-300">
                                  <strong>Tel:</strong> {a.phone}
                                </span>
                              )}
                              {a.whatsappGroupLink && (
                                <a
                                  href={a.whatsappGroupLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                                >
                                  WhatsApp Group Link ↗
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      {a.status === "PENDING" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">/store/</span>
                            <input
                              value={approveSlugs[a.id] ?? a.slug}
                              onChange={(e) =>
                                setApproveSlugs((s) => ({ ...s, [a.id]: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }))
                              }
                              className={`${inputCls} h-9 w-48 pl-14 text-xs`}
                              aria-label="Public store address"
                            />
                          </div>
                          <button
                            onClick={() => approveSingleApp(a)}
                            disabled={busy || bulkApproving}
                            className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                          >
                            {approvingAppId === a.id ? "Approving…" : "Approve"}
                          </button>
                          <input
                            value={notes[a.id] ?? ""}
                            onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))}
                            placeholder="Reason (optional)"
                            className="h-9 w-40 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-100 dark:placeholder:text-slate-500"
                          />
                          <button
                            onClick={() => call("/api/admin/storefronts", { userId: a.userId, action: "REJECT", note: notes[a.id] ?? "" }, "Application rejected.")}
                            disabled={busy}
                            className="h-9 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">The user can re-apply from their dashboard.</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          );
        })()}
      </section>

      {/* Enable form with searchable customer picker */}
      <form onSubmit={enable} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141D]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Enable storefront</h2>
          {selectedCandidate?.storeStatus && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                selectedCandidate.storeStatus === "ENABLED"
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : selectedCandidate.storeStatus === "REJECTED"
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
              }`}
            >
              Existing store: {selectedCandidate.storeStatus}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div ref={pickerRef} className="relative flex-1 min-w-60">
            <input
              type="text"
              value={userQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setUserQuery(e.target.value);
                setUserId("");
                setSelectedCandidate(null);
                setDropdownOpen(true);
              }}
              placeholder="Search phone, email, username, or name..."
              className={`${inputCls} dark:bg-[#11141D]`}
            />
            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#11141D]">
                {filteredCandidates.length === 0 ? (
                  <p className="px-3 py-3 text-xs text-slate-400">No matching users found.</p>
                ) : (
                  filteredCandidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => pickCandidate(c)}
                      className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs transition hover:bg-violet-50 dark:border-slate-800 dark:hover:bg-violet-500/10 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {c.name || c.label}
                          {c.username ? (
                            <span className="ml-1.5 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                              @{c.username}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {[c.email, c.phone].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {c.storeSlug ? (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {c.storeStatus}: /{c.storeSlug}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                          No store
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="relative flex-1 min-w-56">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">/store/</span>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder="store-address e.g. kofi-data"
              pattern="[a-z0-9][a-z0-9-]{2,31}"
              required
              className={`${inputCls} pl-16`}
            />
          </div>

          <button
            type="submit"
            disabled={busy || !userId}
            className="h-10 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
          >
            {selectedCandidate?.storeSlug ? "Enable / Update" : "Enable"}
          </button>
        </div>
      </form>

      {/* Storefront filters & search */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: "ALL", label: "All" },
              { id: "ENABLED", label: "Enabled" },
              { id: "PAUSED", label: "Paused by user" },
              { id: "SUSPENDED", label: "Suspended" },
              { id: "PENDING", label: "Pending" },
              { id: "REJECTED", label: "Rejected" },
              { id: "NOT_ENABLED", label: "Revoked" },
            ] as const).map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-violet-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {f.label} ({statusCounts[f.id]})
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={storeSearch}
              onChange={(e) => setStoreSearch(e.target.value)}
              placeholder="Search store, slug, owner..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-[#11141D] dark:text-white"
            />
          </div>
          <select
            value={storeSort}
            onChange={(e) => setStoreSort(e.target.value as typeof storeSort)}
            aria-label="Sort storefronts"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-[#11141D] dark:text-slate-200 cursor-pointer"
          >
            <option value="default">Sort: Default</option>
            <option value="available_desc">Available: High → Low</option>
            <option value="available_asc">Available: Low → High</option>
            <option value="pending_desc">Pending Clearance: High → Low</option>
            <option value="pending_asc">Pending Clearance: Low → High</option>
          </select>
        </div>

        {/* Bulk action bar */}
        {selectedStoreIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-2.5 dark:border-violet-500/30 dark:bg-violet-500/10">
            <div className="flex items-center gap-2 text-xs font-bold text-violet-900 dark:text-violet-200">
              <span>{selectedStoreIds.size} storefront(s) selected</span>
              <button
                type="button"
                onClick={() => setSelectedStoreIds(new Set())}
                className="font-normal underline text-violet-700 dark:text-violet-300 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkStoreBusy}
                onClick={() => runBulkStoreAction("UNPAUSE_LOCK")}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Bulk Unpause &amp; Lock
              </button>
              <button
                type="button"
                disabled={bulkStoreBusy}
                onClick={() => runBulkStoreAction("ALLOW_PAUSE")}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="h-3.5 w-3.5" />
                Bulk Allow Pause
              </button>
              <button
                type="button"
                disabled={bulkStoreBusy}
                onClick={() => runBulkStoreAction("SUSPEND")}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
              >
                Bulk Suspend
              </button>
              <button
                type="button"
                disabled={bulkStoreBusy}
                onClick={() => runBulkStoreAction("REACTIVATE")}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                Bulk Re-enable
              </button>
              <button
                type="button"
                disabled={bulkStoreBusy}
                onClick={() => runBulkStoreAction("REMOVE")}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bulk Remove
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Storefront list */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11141D]">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-white/5">
            <tr>
              <th className="px-3 py-2 w-8">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAllStores}
                  className="rounded border-slate-300 text-violet-600"
                />
              </th>
              <th className="px-4 py-2">Owner</th>
              <th className="px-4 py-2">Store</th>
              <th className="px-4 py-2 text-right">
                <button
                  type="button"
                  onClick={() =>
                    setStoreSort((prev) =>
                      prev === "available_desc" ? "available_asc" : "available_desc"
                    )
                  }
                  className="inline-flex items-center gap-1 uppercase hover:text-violet-600 cursor-pointer"
                >
                  Available
                  {storeSort === "available_desc" ? " ↓" : storeSort === "available_asc" ? " ↑" : ""}
                </button>
              </th>
              <th className="px-4 py-2 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() =>
                    setStoreSort((prev) =>
                      prev === "pending_desc" ? "pending_asc" : "pending_desc"
                    )
                  }
                  className="inline-flex items-center gap-1 uppercase hover:text-violet-600 cursor-pointer"
                >
                  Pending Clearance
                  {storeSort === "pending_desc" ? " ↓" : storeSort === "pending_asc" ? " ↑" : ""}
                </button>
              </th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStorefronts.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No storefronts match the current filter</td></tr>
            )}
            {filteredStorefronts.map((s) => (
              <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selectedStoreIds.has(s.id)}
                    onChange={() => toggleSelectStore(s.id)}
                    className="rounded border-slate-300 text-violet-600"
                  />
                </td>
                <td className="px-4 py-2">{s.owner}</td>
                <td className="px-4 py-2">
                  <a
                    href={buildStorefrontUrl(s.slug, storefrontDomain)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-violet-600 hover:underline dark:text-violet-400"
                  >
                    {storefrontDomain}/{s.slug}
                  </a>
                  <span className="ml-2 text-slate-400">{s.name}</span>
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                  GHS {(s.availableBalance ?? 0).toFixed(2)}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                  GHS {(s.pendingBalance ?? 0).toFixed(2)}
                </td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === "ENABLED" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : s.status === "SUSPENDED" ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : s.status === "PENDING" ? "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" : s.status === "REJECTED" ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-slate-100 text-slate-500 dark:bg-white/10"}`}>
                      {s.status}
                    </span>
                    {s.status === "ENABLED" && s.isActive === false && (
                      <div className="inline-flex items-center gap-1">
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          Paused by user
                        </span>
                        <button
                          type="button"
                          disabled={bulkStoreBusy}
                          onClick={() => runSinglePauseAction(s.id, "UNPAUSE_LOCK")}
                          title="Unpause storefront and lock owner from pausing again"
                          aria-label={`Unpause ${s.name}`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 shadow-sm cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current ml-0.5" />
                        </button>
                      </div>
                    )}
                    {s.status === "ENABLED" && s.isActive !== false && s.pauseLocked && (
                      <div className="inline-flex items-center gap-1">
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <Lock className="h-2.5 w-2.5" />
                          Pause locked
                        </span>
                        <button
                          type="button"
                          disabled={bulkStoreBusy}
                          onClick={() => runSinglePauseAction(s.id, "ALLOW_PAUSE")}
                          title="Grant user access to pause their storefront again"
                          className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-700/60 dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                        >
                          <Unlock className="h-2.5 w-2.5" />
                          Allow Pause
                        </button>
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStorefrontTab("details");
                        setEditingStorefrontId(s.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStorefrontTab("packages");
                        setEditingStorefrontId(s.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-700/60 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25 cursor-pointer"
                    >
                      Prices
                    </button>
                    {s.status === "ENABLED" ? (
                      <button onClick={() => setStatus(s, "SUSPEND")} disabled={busy} className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-400 disabled:opacity-50 cursor-pointer">
                        Suspend
                      </button>
                    ) : s.status === "SUSPENDED" ? (
                      <>
                        <button
                          onClick={() => setStatus(s, "REACTIVATE")}
                          disabled={busy}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                        >
                          Re-enable
                        </button>
                        <button
                          onClick={() => setStatus(s, "REVOKE")}
                          disabled={busy}
                          className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                        >
                          Revoke
                        </button>
                      </>
                    ) : s.status === "NOT_ENABLED" || s.status === "REJECTED" ? (
                      <button
                        onClick={() => setStatus(s, "REACTIVATE")}
                        disabled={busy}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        Re-enable
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
      )}

      <EditStorefrontModal
        storefrontId={editingStorefrontId}
        initialTab={editingStorefrontTab}
        onClose={() => setEditingStorefrontId(null)}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
