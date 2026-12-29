"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Tag,
  Snowflake,
  EyeOff,
  Eye,
  Trash2,
  Megaphone,
  Bell,
  Users,
  Send,
  Save,
  X,
  Search,
  PauseCircle,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
} from "lucide-react";
import { formatGHS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface ControlSubAgent {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status?: string;
  balance?: number;
  orderCount: number;
  tierLevel?: 1 | 2 | 3;
  referredByName?: string | null;
}

interface ControlPackage {
  packageId: string;
  network: string;
  name: string;
  gbAmount: number;
  agentCost: number;
  subAgentWholesalePrice: number;
  profitMargin: number;
  isCustomized: boolean;
  promoPriceGHS?: number | null;
  promoLabel?: string | null;
  promoAudience?: string;
  promoRecipientIds?: string[];
  promoEndsAt?: string | null;
  isFrozen?: boolean;
  isHidden?: boolean;
}

interface AnnouncementState {
  enabled: boolean;
  title: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
}

export function AffiliateControlDeck({
  subAgents: initialSubAgents,
  onRefreshOverview,
}: {
  subAgents: ControlSubAgent[];
  onRefreshOverview?: () => void;
}) {
  const { toast } = useToast();
  const [section, setSection] = useState<"promos" | "announcements" | "subagents">("promos");
  const [loading, setLoading] = useState(true);
  const [packages, setPackages] = useState<ControlPackage[]>([]);
  const [subAgents, setSubAgents] = useState<ControlSubAgent[]>(initialSubAgents);
  const [networkFilter, setNetworkFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [pkgBusyId, setPkgBusyId] = useState<string | null>(null);

  // Promo modal state
  const [promoPkg, setPromoPkg] = useState<ControlPackage | null>(null);
  const [promoPrice, setPromoPrice] = useState("");
  const [promoLabel, setPromoLabel] = useState("");
  const [promoAudience, setPromoAudience] = useState<"ALL" | "SELECTED">("ALL");
  const [promoRecipients, setPromoRecipients] = useState<string[]>([]);
  const [promoEndsAt, setPromoEndsAt] = useState("");
  const [promoSearch, setPromoSearch] = useState("");
  const [savingPromo, setSavingPromo] = useState(false);

  // Announcement state
  const [ann, setAnn] = useState<AnnouncementState>({
    enabled: false,
    title: "",
    message: "",
    tone: "info",
  });
  const [savingAnn, setSavingAnn] = useState(false);

  // Notification blast state
  const [notifTarget, setNotifTarget] = useState<"ALL" | "SELECTED">("ALL");
  const [notifRecipients, setNotifRecipients] = useState<string[]>([]);
  const [notifType, setNotifType] = useState<"INFO" | "SUCCESS" | "WARNING" | "DANGER">("INFO");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [notifSearch, setNotifSearch] = useState("");
  const [sendingNotif, setSendingNotif] = useState(false);

  // Sub-agent control state
  const [subSearch, setSubSearch] = useState("");
  const [subBusyId, setSubBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSubAgents(initialSubAgents);
  }, [initialSubAgents]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [priceRes, annRes] = await Promise.all([
        fetch("/api/affiliate/pricing", { cache: "no-store" }),
        fetch("/api/affiliate/announcements", { cache: "no-store" }),
      ]);
      if (priceRes.ok) {
        const json = await priceRes.json();
        setPackages(Array.isArray(json.sheet) ? json.sheet : []);
      }
      if (annRes.ok) {
        const json = await annRes.json();
        if (json.announcement) {
          setAnn({
            enabled: Boolean(json.announcement.enabled),
            title: json.announcement.title || "",
            message: json.announcement.message || "",
            tone: json.announcement.tone || "info",
          });
        }
      }
    } catch {
      toast("Failed to load control panel data.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openPromoModal = (pkg: ControlPackage) => {
    setPromoPkg(pkg);
    setPromoPrice(pkg.promoPriceGHS ? String(pkg.promoPriceGHS) : String(pkg.subAgentWholesalePrice));
    setPromoLabel(pkg.promoLabel || "Special Promo");
    setPromoAudience(pkg.promoAudience === "SELECTED" ? "SELECTED" : "ALL");
    setPromoRecipients(Array.isArray(pkg.promoRecipientIds) ? pkg.promoRecipientIds : []);
    setPromoEndsAt(pkg.promoEndsAt ? pkg.promoEndsAt.slice(0, 16) : "");
    setPromoSearch("");
  };

  const handleSavePromo = async (clear = false) => {
    if (!promoPkg) return;
    setSavingPromo(true);
    try {
      const numPrice = parseFloat(promoPrice);
      if (!clear && (isNaN(numPrice) || numPrice <= 0)) {
        toast("Enter a valid promo price.", "error");
        setSavingPromo(false);
        return;
      }
      if (!clear && promoAudience === "SELECTED" && promoRecipients.length === 0) {
        toast("Select at least one sub-agent for this promo.", "error");
        setSavingPromo(false);
        return;
      }

      const res = await fetch("/api/affiliate/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prices: [
            {
              packageId: promoPkg.packageId,
              priceGHS: promoPkg.subAgentWholesalePrice,
              promoPriceGHS: clear ? null : numPrice,
              promoLabel: clear ? null : promoLabel.trim() || "Promo",
              promoAudience: clear ? "ALL" : promoAudience,
              promoRecipientIds: clear || promoAudience === "ALL" ? [] : promoRecipients,
              promoEndsAt: clear || !promoEndsAt ? null : new Date(promoEndsAt).toISOString(),
            },
          ],
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast(json.error || "Failed to save promo price.", "error");
        return;
      }
      toast(clear ? "Promo cleared." : "Promo pricing saved!", "success");
      setPromoPkg(null);
      await loadData();
    } catch {
      toast("Error saving promo pricing.", "error");
    } finally {
      setSavingPromo(false);
    }
  };

  const handleToggleVisibility = async (
    pkg: ControlPackage,
    patch: { isFrozen?: boolean; isHidden?: boolean }
  ) => {
    setPkgBusyId(pkg.packageId);
    try {
      const res = await fetch("/api/affiliate/pricing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkg.packageId, ...patch }),
      });
      if (!res.ok) {
        toast("Failed to update package status.", "error");
        return;
      }
      setPackages((prev) =>
        prev.map((p) => (p.packageId === pkg.packageId ? { ...p, ...patch } : p))
      );
      if (typeof patch.isFrozen === "boolean") {
        toast(
          patch.isFrozen ? `${pkg.name} frozen for sub-agents.` : `${pkg.name} unfrozen.`,
          "info"
        );
      }
      if (typeof patch.isHidden === "boolean") {
        toast(
          patch.isHidden ? `${pkg.name} hidden from sub-agents.` : `${pkg.name} visible again.`,
          "info"
        );
      }
    } finally {
      setPkgBusyId(null);
    }
  };

  const handleResetPrice = async (pkg: ControlPackage) => {
    if (!window.confirm(`Delete your custom price override for ${pkg.name}? It will revert to your base cost.`)) {
      return;
    }
    setPkgBusyId(pkg.packageId);
    try {
      const res = await fetch(
        `/api/affiliate/pricing?packageId=${encodeURIComponent(pkg.packageId)}&mode=reset`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        toast("Failed to delete price override.", "error");
        return;
      }
      toast(`Deleted custom price for ${pkg.name}.`, "success");
      await loadData();
    } finally {
      setPkgBusyId(null);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    try {
      const res = await fetch("/api/affiliate/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ann),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save announcement.", "error");
        return;
      }
      toast(
        ann.enabled
          ? "Sub-agent dashboard announcement published!"
          : "Announcement saved (currently hidden).",
        "success"
      );
    } finally {
      setSavingAnn(false);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) {
      toast("Enter both a title and message.", "error");
      return;
    }
    if (notifTarget === "SELECTED" && notifRecipients.length === 0) {
      toast("Select at least one sub-agent.", "error");
      return;
    }
    setSendingNotif(true);
    try {
      const res = await fetch("/api/affiliate/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: notifTitle.trim(),
          message: notifMessage.trim(),
          type: notifType,
          target: notifTarget,
          recipientIds: notifTarget === "SELECTED" ? notifRecipients : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to send notification.", "error");
        return;
      }
      toast(`Notification sent to ${json.sent} sub-agent(s)!`, "success");
      setNotifTitle("");
      setNotifMessage("");
      setNotifRecipients([]);
    } finally {
      setSendingNotif(false);
    }
  };

  const handleToggleSubAgentStatus = async (sub: ControlSubAgent) => {
    const nextStatus = sub.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    const ok = window.confirm(
      nextStatus === "SUSPENDED"
        ? `Pause ${sub.name}'s sub-agent account?`
        : `Re-enable ${sub.name}'s sub-agent account?`
    );
    if (!ok) return;
    setSubBusyId(sub.id);
    try {
      const res = await fetch("/api/affiliate/subagents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subAgentId: sub.id, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not update sub-agent status.", "error");
        return;
      }
      setSubAgents((prev) =>
        prev.map((s) => (s.id === sub.id ? { ...s, status: nextStatus } : s))
      );
      toast(`${sub.name} is now ${nextStatus}.`, "success");
      onRefreshOverview?.();
    } finally {
      setSubBusyId(null);
    }
  };

  const filteredPackages = useMemo(() => {
    return packages.filter((p) => {
      if (networkFilter !== "ALL" && p.network.toUpperCase() !== networkFilter) return false;
      if (statusFilter === "PROMO" && !(p.promoPriceGHS && p.promoPriceGHS > 0)) return false;
      if (statusFilter === "FROZEN" && !p.isFrozen) return false;
      if (statusFilter === "HIDDEN" && !p.isHidden) return false;
      if (statusFilter === "CUSTOM" && !p.isCustomized) return false;
      return true;
    });
  }, [packages, networkFilter, statusFilter]);

  const filteredSubAgents = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    if (!q) return subAgents;
    return subAgents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || "").toLowerCase().includes(q)
    );
  }, [subAgents, subSearch]);

  const toneClasses = {
    info: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
    warning: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
    danger: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
  };

  return (
    <div className="space-y-5">
      {/* Section Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
        {[
          { key: "promos", label: "Promo Pricing, Freeze & Hide", icon: Tag },
          { key: "announcements", label: "Announcements & Notifications", icon: Megaphone },
          { key: "subagents", label: `Sub-Agent Controls (${subAgents.length})`, icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key as typeof section)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer",
                active
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: PROMO PRICING, FREEZE, HIDE & DELETE */}
      {section === "promos" && (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                Promo Pricing &amp; Package Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Give everyone or specific sub-agents promo prices, freeze packages, hide them, or delete custom overrides.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={networkFilter}
                onChange={(e) => setNetworkFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ALL">All Networks</option>
                <option value="MTN">MTN</option>
                <option value="TELECEL">Telecel</option>
                <option value="AIRTELTIGO">AirtelTigo</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ALL">All Packages</option>
                <option value="PROMO">Active Promo</option>
                <option value="FROZEN">Frozen</option>
                <option value="HIDDEN">Hidden</option>
                <option value="CUSTOM">Customized</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-14">
              <Spinner className="h-6 w-6 text-emerald-600" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-3">Package</th>
                    <th className="px-4 py-3">Your Cost</th>
                    <th className="px-4 py-3">Sub-Agent Price</th>
                    <th className="px-4 py-3">Promo / Status</th>
                    <th className="px-4 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPackages.map((pkg) => {
                    const hasPromo = Boolean(pkg.promoPriceGHS && pkg.promoPriceGHS > 0);
                    const busy = pkgBusyId === pkg.packageId;
                    return (
                      <tr key={pkg.packageId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900 dark:text-white">{pkg.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {pkg.network} · {pkg.gbAmount} GB
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-600 dark:text-slate-300">
                          {formatGHS(pkg.agentCost)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                          {formatGHS(pkg.subAgentWholesalePrice)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {hasPromo && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <Tag className="h-3 w-3" />
                                {formatGHS(pkg.promoPriceGHS!)} ·{" "}
                                {pkg.promoAudience === "SELECTED"
                                  ? `${pkg.promoRecipientIds?.length || 0} selected`
                                  : "Everyone"}
                              </span>
                            )}
                            {pkg.isFrozen && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                                <Snowflake className="h-3 w-3" /> Frozen
                              </span>
                            )}
                            {pkg.isHidden && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                                <EyeOff className="h-3 w-3" /> Hidden
                              </span>
                            )}
                            {!hasPromo && !pkg.isFrozen && !pkg.isHidden && (
                              <span className="text-[11px] text-slate-400">Active</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openPromoModal(pkg)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300 cursor-pointer"
                            >
                              <Tag className="h-3 w-3" /> Promo
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggleVisibility(pkg, { isFrozen: !pkg.isFrozen })
                              }
                              title={pkg.isFrozen ? "Unfreeze package" : "Freeze package"}
                              className={cn(
                                "inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer",
                                pkg.isFrozen
                                  ? "border-sky-300 bg-sky-100 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                  : "border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              )}
                            >
                              <Snowflake className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggleVisibility(pkg, { isHidden: !pkg.isHidden })
                              }
                              title={pkg.isHidden ? "Show to sub-agents" : "Hide from sub-agents"}
                              className={cn(
                                "inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer",
                                pkg.isHidden
                                  ? "border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              )}
                            >
                              {pkg.isHidden ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {pkg.isCustomized && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleResetPrice(pkg)}
                                title="Delete custom price override"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ANNOUNCEMENT DECK & NOTIFICATION BLAST */}
      {section === "announcements" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Announcement Deck */}
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-emerald-500" />
                  Sub-Agent Dashboard Announcement
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shows as a banner on your sub-agents&apos; <strong>dashboard</strong> (never on storefronts).
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={ann.enabled}
                  onChange={(e) => setAnn((p) => ({ ...p, enabled: e.target.checked }))}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>{ann.enabled ? "Live" : "Off"}</span>
              </label>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={ann.title}
                  onChange={(e) => setAnn((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Headline (e.g. Weekend Promo!)"
                  className="sm:col-span-2 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <select
                  value={ann.tone}
                  onChange={(e) =>
                    setAnn((p) => ({
                      ...p,
                      tone: e.target.value as AnnouncementState["tone"],
                    }))
                  }
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="info">Info (Blue)</option>
                  <option value="success">Success (Green)</option>
                  <option value="warning">Warning (Amber)</option>
                  <option value="danger">Urgent (Red)</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={ann.message}
                onChange={(e) => setAnn((p) => ({ ...p, message: e.target.value }))}
                placeholder="Write the message your sub-agents will see at the top of their dashboard..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {/* Live Preview */}
            {(ann.title || ann.message) && (
              <div className={cn("rounded-xl border px-3.5 py-2.5 text-xs space-y-0.5", toneClasses[ann.tone])}>
                <p className="font-bold flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>{ann.title || "Announcement Preview"}</span>
                </p>
                {ann.message && <p className="opacity-90">{ann.message}</p>}
              </div>
            )}

            <button
              type="submit"
              disabled={savingAnn}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAnn ? "Saving..." : "Save Announcement"}
            </button>
          </form>

          {/* Send Notification Banner */}
          <form
            onSubmit={handleSendNotification}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-indigo-500" />
                Send Notification to Sub-Agents
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pushes straight to your sub-agents&apos; notification bell and alert banner.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNotifTarget("ALL")}
                className={cn(
                  "flex-1 h-9 rounded-xl border text-xs font-bold cursor-pointer",
                  notifTarget === "ALL"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 dark:border-slate-700"
                )}
              >
                Everyone ({subAgents.length})
              </button>
              <button
                type="button"
                onClick={() => setNotifTarget("SELECTED")}
                className={cn(
                  "flex-1 h-9 rounded-xl border text-xs font-bold cursor-pointer",
                  notifTarget === "SELECTED"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 dark:border-slate-700"
                )}
              >
                Specific ({notifRecipients.length})
              </button>
            </div>

            {notifTarget === "SELECTED" && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-2 max-h-40 overflow-y-auto">
                <input
                  type="text"
                  value={notifSearch}
                  onChange={(e) => setNotifSearch(e.target.value)}
                  placeholder="Search sub-agents..."
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs"
                />
                {subAgents
                  .filter(
                    (s) =>
                      !notifSearch.trim() ||
                      s.name.toLowerCase().includes(notifSearch.toLowerCase()) ||
                      s.email.toLowerCase().includes(notifSearch.toLowerCase())
                  )
                  .map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={notifRecipients.includes(s.id)}
                        onChange={() =>
                          setNotifRecipients((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span className="font-semibold truncate">{s.name}</span>
                      <span className="text-[11px] text-slate-400 truncate">{s.email}</span>
                    </label>
                  ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Notification title"
                className="sm:col-span-2 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as typeof notifType)}
                className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="INFO">Info</option>
                <option value="SUCCESS">Success</option>
                <option value="WARNING">Warning</option>
                <option value="DANGER">Urgent</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder="Write your notification message..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={sendingNotif || subAgents.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingNotif ? "Sending..." : "Send Notification"}
            </button>
          </form>
        </div>
      )}

      {/* SECTION 3: SUB-AGENT ACCOUNT CONTROLS */}
      {section === "subagents" && (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sub-Agent Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pause (freeze) or re-enable your direct (Tier 1) sub-agents anytime.
              </p>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Search sub-agents..."
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          {filteredSubAgents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No sub-agents found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-3">Sub-Agent</th>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3">Orders</th>
                    <th className="px-4 py-3">Balance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSubAgents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{s.name}</p>
                        <p className="text-[11px] text-slate-400">{s.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Tier {s.tierLevel || 1}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">{s.orderCount}</td>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {formatGHS(s.balance ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        {s.status === "SUSPENDED" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3" /> Paused
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {s.tierLevel === 1 || !s.tierLevel ? (
                          <button
                            type="button"
                            disabled={subBusyId === s.id}
                            onClick={() => handleToggleSubAgentStatus(s)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer",
                              s.status === "SUSPENDED"
                                ? "bg-emerald-600/10 text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
                                : "bg-rose-600/10 text-rose-700 hover:bg-rose-600/20 dark:text-rose-300"
                            )}
                          >
                            {s.status === "SUSPENDED" ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" /> Re-enable
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" /> Pause
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Indirect</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PROMO PRICING MODAL */}
      {promoPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setPromoPkg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4 dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Set Promo Price · {promoPkg.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Your cost: <strong>{formatGHS(promoPkg.agentCost)}</strong> · Regular price:{" "}
                  <strong>{formatGHS(promoPkg.subAgentWholesalePrice)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPromoPkg(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Promo Price (GHS)</label>
                <input
                  type="number"
                  step="0.01"
                  min={promoPkg.agentCost}
                  value={promoPrice}
                  onChange={(e) => setPromoPrice(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Label</label>
                <input
                  type="text"
                  value={promoLabel}
                  onChange={(e) => setPromoLabel(e.target.value)}
                  placeholder="Weekend Promo"
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Expires At (Optional)</label>
              <input
                type="datetime-local"
                value={promoEndsAt}
                onChange={(e) => setPromoEndsAt(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold block">Who gets this promo?</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPromoAudience("ALL")}
                  className={cn(
                    "flex-1 h-9 rounded-xl border text-xs font-bold cursor-pointer",
                    promoAudience === "ALL"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-slate-200 text-slate-600 dark:border-slate-700"
                  )}
                >
                  Everyone
                </button>
                <button
                  type="button"
                  onClick={() => setPromoAudience("SELECTED")}
                  className={cn(
                    "flex-1 h-9 rounded-xl border text-xs font-bold cursor-pointer",
                    promoAudience === "SELECTED"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-slate-200 text-slate-600 dark:border-slate-700"
                  )}
                >
                  Specific Sub-Agents ({promoRecipients.length})
                </button>
              </div>

              {promoAudience === "SELECTED" && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-2 max-h-40 overflow-y-auto">
                  <input
                    type="text"
                    value={promoSearch}
                    onChange={(e) => setPromoSearch(e.target.value)}
                    placeholder="Search sub-agents..."
                    className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  {subAgents
                    .filter(
                      (s) =>
                        !promoSearch.trim() ||
                        s.name.toLowerCase().includes(promoSearch.toLowerCase()) ||
                        s.email.toLowerCase().includes(promoSearch.toLowerCase())
                    )
                    .map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={promoRecipients.includes(s.id)}
                          onChange={() =>
                            setPromoRecipients((prev) =>
                              prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                            )
                          }
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        <span className="font-semibold truncate">{s.name}</span>
                      </label>
                    ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {promoPkg.promoPriceGHS ? (
                <button
                  type="button"
                  disabled={savingPromo}
                  onClick={() => handleSavePromo(true)}
                  className="h-10 rounded-xl border border-rose-200 px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  Clear Promo
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPromoPkg(null)}
                  className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold cursor-pointer dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPromo}
                  onClick={() => handleSavePromo(false)}
                  className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {savingPromo ? "Saving..." : "Save Promo"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
