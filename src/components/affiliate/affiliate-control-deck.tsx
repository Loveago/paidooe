"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Tag,
  Snowflake,
  EyeOff,
  Eye,
  RotateCcw,
  Megaphone,
  Bell,
  Users,
  Send,
  Save,
  Search,
  PauseCircle,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
  Check,
  ImagePlus,
  Trash2,
  X,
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

interface DraftRow {
  priceGHS: string;
  promoPriceGHS: string;
  dirty: boolean;
}

interface AnnouncementState {
  enabled: boolean;
  title: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
}

interface AffiliatePopupState {
  enabled: boolean;
  title: string;
  message: string;
  imageUrl: string | null;
  buttonLabel: string;
  buttonUrl: string;
}

const NETWORK_BADGE: Record<string, { dot: string; text: string; bg: string }> = {
  MTN: {
    dot: "bg-amber-400",
    text: "text-amber-800 dark:text-amber-300",
    bg: "bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30",
  },
  TELECEL: {
    dot: "bg-red-500",
    text: "text-red-700 dark:text-red-300",
    bg: "bg-red-50 border-red-200 dark:bg-red-500/10 dark:border-red-500/30",
  },
  AIRTELTIGO: {
    dot: "bg-blue-500",
    text: "text-blue-700 dark:text-blue-300",
    bg: "bg-blue-50 border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/30",
  },
};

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
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [subAgents, setSubAgents] = useState<ControlSubAgent[]>(initialSubAgents);

  // Filters
  const [networkFilter, setNetworkFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PROMO" | "FROZEN" | "HIDDEN" | "CUSTOM">("ALL");
  const [pkgSearch, setPkgSearch] = useState("");
  const [pkgBusyId, setPkgBusyId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Global Promo Settings (Pricing-Profile style — applies to all packages with a promo price)
  const [promoEnabled, setPromoEnabled] = useState(false);
  const [promoLabel, setPromoLabel] = useState("Special Promo");
  const [promoAudience, setPromoAudience] = useState<"ALL" | "SELECTED">("ALL");
  const [promoRecipients, setPromoRecipients] = useState<string[]>([]);
  const [promoEndsAt, setPromoEndsAt] = useState("");
  const [promoSearch, setPromoSearch] = useState("");
  const [showSubCountdown, setShowSubCountdown] = useState(false);
  const [promoCountdownSub, setPromoCountdownSub] = useState("");

  // Announcement state
  const [ann, setAnn] = useState<AnnouncementState>({
    enabled: false,
    title: "",
    message: "",
    tone: "info",
  });
  const [savingAnn, setSavingAnn] = useState(false);

  // Sub-affiliate Pop-Up Notification state
  const popupFileRef = useRef<HTMLInputElement>(null);
  const [popup, setPopup] = useState<AffiliatePopupState>({
    enabled: false,
    title: "",
    message: "",
    imageUrl: null,
    buttonLabel: "Got it",
    buttonUrl: "",
  });
  const [savingPopup, setSavingPopup] = useState(false);
  const [uploadingPopupImg, setUploadingPopupImg] = useState(false);
  const [showPopupPreview, setShowPopupPreview] = useState(false);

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

  const hydrateDrafts = (list: ControlPackage[]) => {
    const next: Record<string, DraftRow> = {};
    let foundPromo: ControlPackage | undefined;
    for (const p of list) {
      next[p.packageId] = {
        priceGHS: Number(p.subAgentWholesalePrice).toFixed(2),
        promoPriceGHS:
          p.promoPriceGHS && p.promoPriceGHS > 0
            ? Number(p.promoPriceGHS).toFixed(2)
            : "",
        dirty: false,
      };
      if (!foundPromo && p.promoPriceGHS && p.promoPriceGHS > 0) {
        foundPromo = p;
      }
    }
    setDrafts(next);
    if (foundPromo) {
      setPromoEnabled(true);
      setPromoLabel(foundPromo.promoLabel || "Special Promo");
      setPromoAudience(foundPromo.promoAudience === "SELECTED" ? "SELECTED" : "ALL");
      setPromoRecipients(
        Array.isArray(foundPromo.promoRecipientIds) ? foundPromo.promoRecipientIds : []
      );
      setPromoEndsAt(foundPromo.promoEndsAt ? foundPromo.promoEndsAt.slice(0, 16) : "");
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [priceRes, annRes, popupRes, cdRes] = await Promise.all([
        fetch("/api/affiliate/pricing", { cache: "no-store" }),
        fetch("/api/affiliate/announcements", { cache: "no-store" }),
        fetch("/api/affiliate/popup", { cache: "no-store" }),
        fetch("/api/affiliate/promo-countdown", { cache: "no-store" }),
      ]);
      if (priceRes.ok) {
        const json = await priceRes.json();
        const sheet: ControlPackage[] = Array.isArray(json.sheet) ? json.sheet : [];
        setPackages(sheet);
        hydrateDrafts(sheet);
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
      if (popupRes.ok) {
        const json = await popupRes.json();
        if (json.popup) {
          setPopup({
            enabled: Boolean(json.popup.enabled),
            title: json.popup.title || "",
            message: json.popup.message || "",
            imageUrl: json.popup.imageUrl || null,
            buttonLabel: json.popup.buttonLabel || "Got it",
            buttonUrl: json.popup.buttonUrl || "",
          });
        }
      }
      if (cdRes.ok) {
        const json = await cdRes.json();
        if (json.countdown) {
          setShowSubCountdown(Boolean(json.countdown.enabled));
          if (typeof json.countdown.subtitle === "string") {
            setPromoCountdownSub(json.countdown.subtitle);
          }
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

  const updateDraft = (packageId: string, field: "priceGHS" | "promoPriceGHS", value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [packageId]: {
        priceGHS: prev[packageId]?.priceGHS ?? "",
        promoPriceGHS: prev[packageId]?.promoPriceGHS ?? "",
        [field]: value,
        dirty: true,
      },
    }));
  };

  const dirtyCount = useMemo(
    () => Object.values(drafts).filter((d) => d.dirty).length,
    [drafts]
  );

  const handleSaveAllPricing = async () => {
    if (promoEnabled && promoAudience === "SELECTED" && promoRecipients.length === 0) {
      toast("Please select at least one sub-agent for promo pricing (or switch to Everyone).", "error");
      return;
    }

    const payload: Array<{
      packageId: string;
      priceGHS: number;
      promoPriceGHS: number | null;
      promoLabel: string | null;
      promoAudience: "ALL" | "SELECTED";
      promoRecipientIds: string[];
      promoEndsAt: string | null;
    }> = [];

    for (const pkg of packages) {
      const d = drafts[pkg.packageId];
      if (!d) continue;
      const regular = parseFloat(d.priceGHS);
      const promoNum = d.promoPriceGHS.trim() ? parseFloat(d.promoPriceGHS) : null;

      // Save dirty rows OR any row with a promo price so global enable/disable/audience syncs cleanly
      const hasAnyPromo =
        (promoNum !== null && !isNaN(promoNum) && promoNum > 0) ||
        Boolean(pkg.promoPriceGHS && pkg.promoPriceGHS > 0);
      if (!d.dirty && !hasAnyPromo) continue;
      if (isNaN(regular) || regular <= 0) continue;

      const applyPromo = promoEnabled && promoNum !== null && !isNaN(promoNum) && promoNum > 0;

      payload.push({
        packageId: pkg.packageId,
        priceGHS: regular,
        promoPriceGHS: applyPromo ? promoNum : null,
        promoLabel: applyPromo ? promoLabel.trim() || "Promo" : null,
        promoAudience: promoAudience,
        promoRecipientIds: promoAudience === "ALL" ? [] : promoRecipients,
        promoEndsAt: applyPromo && promoEndsAt ? new Date(promoEndsAt).toISOString() : null,
      });
    }

    if (payload.length === 0) {
      toast("No changes to save yet — edit a price or promo field first.", "info");
      return;
    }

    setSavingAll(true);
    try {
      // Save sub-agent countdown visibility alongside promo pricing
      void fetch("/api/affiliate/promo-countdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: promoEnabled && showSubCountdown && Boolean(promoEndsAt),
          title: promoLabel.trim() || "Limited Time Promo!",
          subtitle: promoCountdownSub.trim(),
          endsAt: promoEndsAt ? new Date(promoEndsAt).toISOString() : null,
        }),
      }).catch(() => null);

      const res = await fetch("/api/affiliate/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices: payload }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast(json.error || "Failed to save pricing.", "error");
        return;
      }
      toast(`Saved ${payload.length} package price${payload.length === 1 ? "" : "s"}!`, "success");
      await loadData();
    } catch {
      toast("Error saving pricing sheet.", "error");
    } finally {
      setSavingAll(false);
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
        toast(patch.isFrozen ? `${pkg.name} frozen.` : `${pkg.name} unfrozen.`, "info");
      }
      if (typeof patch.isHidden === "boolean") {
        toast(patch.isHidden ? `${pkg.name} hidden from sub-agents.` : `${pkg.name} visible again.`, "info");
      }
    } finally {
      setPkgBusyId(null);
    }
  };

  const handleResetPrice = async (pkg: ControlPackage) => {
    if (!window.confirm(`Reset ${pkg.name} back to your base cost and clear its custom price/promo?`)) {
      return;
    }
    setPkgBusyId(pkg.packageId);
    try {
      const res = await fetch(
        `/api/affiliate/pricing?packageId=${encodeURIComponent(pkg.packageId)}&mode=reset`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        toast("Failed to reset package price.", "error");
        return;
      }
      toast(`Reset ${pkg.name} to base cost.`, "success");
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
          ? "Dashboard announcement published to your sub-agents!"
          : "Announcement saved (turned off).",
        "success"
      );
    } finally {
      setSavingAnn(false);
    }
  };

  const handlePopupImageUpload = async (file: File) => {
    setUploadingPopupImg(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/affiliate/popup-upload", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Image upload failed.", "error");
        return;
      }
      setPopup((p) => ({ ...p, imageUrl: json.url }));
      toast("Pop-up image uploaded!", "success");
    } catch {
      toast("Upload failed. Please try again.", "error");
    } finally {
      setUploadingPopupImg(false);
      if (popupFileRef.current) popupFileRef.current.value = "";
    }
  };

  const handleSavePopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPopup(true);
    try {
      const res = await fetch("/api/affiliate/popup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(popup),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save pop-up notification.", "error");
        return;
      }
      toast(
        popup.enabled
          ? "Pop-up notification activated for your sub-affiliates!"
          : "Pop-up notification saved (turned off).",
        "success"
      );
    } catch {
      toast("Error saving pop-up notification.", "error");
    } finally {
      setSavingPopup(false);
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

  const groupedPackages = useMemo(() => {
    const q = pkgSearch.trim().toLowerCase();
    const filtered = packages.filter((p) => {
      if (networkFilter !== "ALL" && p.network.toUpperCase() !== networkFilter) return false;
      if (statusFilter === "PROMO" && !(p.promoPriceGHS && p.promoPriceGHS > 0)) return false;
      if (statusFilter === "FROZEN" && !p.isFrozen) return false;
      if (statusFilter === "HIDDEN" && !p.isHidden) return false;
      if (statusFilter === "CUSTOM" && !p.isCustomized) return false;
      if (q && !p.name.toLowerCase().includes(q) && !`${p.gbAmount}gb`.includes(q)) return false;
      return true;
    });

    const groups = new Map<string, ControlPackage[]>();
    for (const p of filtered) {
      const key = p.network.toUpperCase();
      const list = groups.get(key) || [];
      list.push(p);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [packages, networkFilter, statusFilter, pkgSearch]);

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
    <div className="space-y-6">
      {/* Clean Sub-Nav Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "promos", label: "Pricing & Promo Profile", icon: Tag },
          { key: "announcements", label: "Announcements & Alerts", icon: Megaphone },
          { key: "subagents", label: `Sub-Agents (${subAgents.length})`, icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key as typeof section)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all cursor-pointer",
                active
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
                  : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: PRICING PROFILE STYLE PROMO & PACKAGE EDITOR */}
      {section === "promos" && (
        <div className="space-y-5">
          {/* Promo Campaign Control Card */}
          <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Promo Pricing Profile
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enable or disable promo pricing, pick who gets it, then type your prices neatly on the packages below.
                  </p>
                </div>
              </div>

              {/* Big Clear ON / OFF Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={promoEnabled}
                onClick={() => setPromoEnabled((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 w-fit",
                  promoEnabled
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                <span
                  className={cn(
                    "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                    promoEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                      promoEnabled ? "translate-x-4.5" : "translate-x-1"
                    )}
                  />
                </span>
                <span>{promoEnabled ? "Promo Pricing ON" : "Promo Pricing OFF"}</span>
              </button>
            </div>

            {/* Promo Meta & Audience Selector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-3 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Promo Name / Label
                </label>
                <input
                  type="text"
                  value={promoLabel}
                  onChange={(e) => setPromoLabel(e.target.value)}
                  placeholder="Weekend Promo"
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Expiry Date (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={promoEndsAt}
                  onChange={(e) => setPromoEndsAt(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="lg:col-span-6 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Who receives promo pricing?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPromoAudience("ALL")}
                    className={cn(
                      "flex items-center justify-center gap-2 h-10 rounded-xl border text-xs font-bold transition cursor-pointer",
                      promoAudience === "ALL"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    )}
                  >
                    {promoAudience === "ALL" && <Check className="h-3.5 w-3.5" />}
                    All Sub-Agents ({subAgents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPromoAudience("SELECTED")}
                    className={cn(
                      "flex items-center justify-center gap-2 h-10 rounded-xl border text-xs font-bold transition cursor-pointer",
                      promoAudience === "SELECTED"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    )}
                  >
                    {promoAudience === "SELECTED" && <Check className="h-3.5 w-3.5" />}
                    Selected Only ({promoRecipients.length})
                  </button>
                </div>
              </div>
            </div>

            {/* Sub-Agent Countdown Timeline Visibility */}
            <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Promo Countdown Timeline (Sub-Agents)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Show or hide the live countdown timer on your sub-agents&apos; dashboard (uses Promo Name &amp; Expiry Date above).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showSubCountdown}
                  onClick={() => setShowSubCountdown((v) => !v)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11px] font-bold cursor-pointer transition",
                    showSubCountdown
                      ? "border-rose-500 bg-rose-600 text-white"
                      : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {showSubCountdown ? "Countdown: VISIBLE" : "Countdown: HIDDEN"}
                </button>
              </div>
              <input
                type="text"
                value={promoCountdownSub}
                onChange={(e) => setPromoCountdownSub(e.target.value)}
                placeholder="Optional subtitle (e.g. Promo prices run until 31 December.)"
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {/* Inline Sub-Agent Picker when "Selected Only" */}
            {promoAudience === "SELECTED" && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-700 dark:bg-slate-950/50">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Choose which sub-agents get promo prices
                  </p>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoSearch}
                      onChange={(e) => setPromoSearch(e.target.value)}
                      placeholder="Filter sub-agents..."
                      className="w-full h-8 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>
                {subAgents.length === 0 ? (
                  <p className="text-xs text-slate-400">You don&apos;t have any sub-agents yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                    {subAgents
                      .filter(
                        (s) =>
                          !promoSearch.trim() ||
                          s.name.toLowerCase().includes(promoSearch.toLowerCase()) ||
                          s.email.toLowerCase().includes(promoSearch.toLowerCase())
                      )
                      .map((s) => {
                        const checked = promoRecipients.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              setPromoRecipients((prev) =>
                                prev.includes(s.id)
                                  ? prev.filter((id) => id !== s.id)
                                  : [...prev, s.id]
                              )
                            }
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                              checked
                                ? "border-emerald-500 bg-emerald-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            )}
                          >
                            {checked && <Check className="h-3 w-3" />}
                            <span>{s.name}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* Save Button Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dirtyCount > 0
                  ? `${dirtyCount} package${dirtyCount === 1 ? "" : "s"} edited — click Save to apply.`
                  : "All prices are floor-protected so you can never sell below your cost."}
              </p>
              <button
                type="button"
                disabled={savingAll}
                onClick={handleSaveAllPricing}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 text-xs font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{savingAll ? "Saving..." : dirtyCount > 0 ? `Save All Changes (${dirtyCount})` : "Save Pricing & Promo"}</span>
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {["ALL", "MTN", "TELECEL", "AIRTELTIGO"].map((net) => {
                const active = networkFilter === net;
                const meta = NETWORK_BADGE[net];
                return (
                  <button
                    key={net}
                    type="button"
                    onClick={() => setNetworkFilter(net)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    )}
                  >
                    {meta && <span className={cn("h-2 w-2 rounded-full", meta.dot)} />}
                    <span>{net === "ALL" ? "All Networks" : net}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pkgSearch}
                  onChange={(e) => setPkgSearch(e.target.value)}
                  placeholder="Search bundle (e.g. 5GB)..."
                  className="h-9 w-48 rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="ALL">All Statuses</option>
                <option value="PROMO">Has Promo</option>
                <option value="CUSTOM">Customized</option>
                <option value="FROZEN">Frozen</option>
                <option value="HIDDEN">Hidden</option>
              </select>
            </div>
          </div>

          {/* Spacious Grouped Pricing Cards */}
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner className="h-7 w-7 text-emerald-600" />
            </div>
          ) : groupedPackages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900">
              No packages match your filters.
            </div>
          ) : (
            <div className="space-y-6">
              {groupedPackages.map(([net, items]) => {
                const badge = NETWORK_BADGE[net] ?? {
                  dot: "bg-slate-400",
                  text: "text-slate-700 dark:text-slate-300",
                  bg: "bg-slate-100 border-slate-200 dark:bg-slate-800 dark:border-slate-700",
                };
                return (
                  <div key={net} className="space-y-3">
                    <div className="flex items-center gap-2.5 px-1">
                      <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black tracking-wide", badge.bg, badge.text)}>
                        <span className={cn("h-2 w-2 rounded-full", badge.dot)} />
                        {net}
                      </span>
                      <span className="text-xs font-medium text-slate-400">
                        {items.length} package{items.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {items.map((pkg) => {
                        const d = drafts[pkg.packageId] ?? {
                          priceGHS: pkg.subAgentWholesalePrice.toFixed(2),
                          promoPriceGHS: "",
                          dirty: false,
                        };
                        const regNum = parseFloat(d.priceGHS);
                        const regMargin = Number.isFinite(regNum)
                          ? Math.round((regNum - pkg.agentCost) * 100) / 100
                          : 0;
                        const promoNum = d.promoPriceGHS.trim() ? parseFloat(d.promoPriceGHS) : null;
                        const promoMargin =
                          promoNum !== null && Number.isFinite(promoNum)
                            ? Math.round((promoNum - pkg.agentCost) * 100) / 100
                            : null;
                        const busy = pkgBusyId === pkg.packageId;

                        return (
                          <div
                            key={pkg.packageId}
                            className={cn(
                              "rounded-2xl border bg-white p-4 space-y-3.5 transition-all dark:bg-slate-900",
                              pkg.isHidden
                                ? "border-rose-200/80 bg-rose-50/20 opacity-80 dark:border-rose-900/50"
                                : pkg.isFrozen
                                ? "border-sky-200/80 bg-sky-50/20 dark:border-sky-900/50"
                                : d.dirty
                                ? "border-emerald-400 ring-1 ring-emerald-400/30"
                                : "border-slate-200 dark:border-slate-800"
                            )}
                          >
                            {/* Card header */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {pkg.name}
                                </h4>
                                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                                  Your Cost: <strong className="text-slate-700 dark:text-slate-200">{formatGHS(pkg.agentCost)}</strong>
                                </p>
                              </div>
                              <div className="flex flex-wrap justify-end gap-1 shrink-0">
                                {pkg.isFrozen && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                                    Frozen
                                  </span>
                                )}
                                {pkg.isHidden && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                                    Hidden
                                  </span>
                                )}
                                {!pkg.isFrozen && !pkg.isHidden && d.dirty && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                    Unsaved
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Neatly aligned price inputs */}
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  <span>Regular (GHS)</span>
                                  <span className={regMargin > 0 ? "text-emerald-600" : "text-slate-400"}>
                                    +{regMargin.toFixed(2)}
                                  </span>
                                </div>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={pkg.agentCost}
                                  value={d.priceGHS}
                                  onChange={(e) =>
                                    updateDraft(pkg.packageId, "priceGHS", e.target.value)
                                  }
                                  className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  <span>Promo (GHS)</span>
                                  {promoMargin !== null && (
                                    <span className={promoMargin > 0 ? "text-emerald-600" : "text-amber-600"}>
                                      +{promoMargin.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={pkg.agentCost}
                                  disabled={!promoEnabled}
                                  placeholder={promoEnabled ? "Optional" : "Promo Off"}
                                  value={d.promoPriceGHS}
                                  onChange={(e) =>
                                    updateDraft(pkg.packageId, "promoPriceGHS", e.target.value)
                                  }
                                  className="w-full h-9 rounded-xl border border-emerald-200 bg-emerald-50/40 px-2.5 font-mono text-xs font-bold text-emerald-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200"
                                />
                              </div>
                            </div>

                            {/* Clear labeled controls */}
                            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleToggleVisibility(pkg, { isFrozen: !pkg.isFrozen })
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                                    pkg.isFrozen
                                      ? "border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                                  )}
                                >
                                  <Snowflake className="h-3 w-3" />
                                  {pkg.isFrozen ? "Unfreeze" : "Freeze"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleToggleVisibility(pkg, { isHidden: !pkg.isHidden })
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                                    pkg.isHidden
                                      ? "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                                  )}
                                >
                                  {pkg.isHidden ? (
                                    <>
                                      <Eye className="h-3 w-3" /> Show
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3 w-3" /> Hide
                                    </>
                                  )}
                                </button>
                              </div>

                              {pkg.isCustomized && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleResetPrice(pkg)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ANNOUNCEMENT DECK, NOTIFICATION BLAST & POP-UP NOTIFICATION */}
      {section === "announcements" && (
        <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-emerald-500" />
                  Dashboard Announcement
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Displays on your sub-agents&apos; <strong>dashboard</strong> only (never on storefronts).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ann.enabled}
                onClick={() => setAnn((p) => ({ ...p, enabled: !p.enabled }))}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-bold cursor-pointer shrink-0",
                  ann.enabled
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800"
                )}
              >
                {ann.enabled ? "Live" : "Off"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  setAnn((p) => ({ ...p, tone: e.target.value as AnnouncementState["tone"] }))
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
              rows={4}
              value={ann.message}
              onChange={(e) => setAnn((p) => ({ ...p, message: e.target.value }))}
              placeholder="Write your announcement message..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />

            {(ann.title || ann.message) && (
              <div className={cn("rounded-2xl border px-4 py-3 text-xs space-y-0.5", toneClasses[ann.tone])}>
                <p className="font-bold flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>{ann.title || "Preview"}</span>
                </p>
                {ann.message && <p className="opacity-90">{ann.message}</p>}
              </div>
            )}

            <button
              type="submit"
              disabled={savingAnn}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAnn ? "Saving..." : "Save Announcement"}
            </button>
          </form>

          <form
            onSubmit={handleSendNotification}
            className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-indigo-500" />
                Send Notification Alert
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pushes immediately to your sub-agents&apos; notification bell.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setNotifTarget("ALL")}
                className={cn(
                  "h-10 rounded-xl border text-xs font-bold cursor-pointer",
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
                  "h-10 rounded-xl border text-xs font-bold cursor-pointer",
                  notifTarget === "SELECTED"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 dark:border-slate-700"
                )}
              >
                Selected ({notifRecipients.length})
              </button>
            </div>

            {notifTarget === "SELECTED" && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 max-h-40 overflow-y-auto">
                <input
                  type="text"
                  value={notifSearch}
                  onChange={(e) => setNotifSearch(e.target.value)}
                  placeholder="Search sub-agents..."
                  className="w-full h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex flex-wrap gap-1.5">
                  {subAgents
                    .filter(
                      (s) =>
                        !notifSearch.trim() ||
                        s.name.toLowerCase().includes(notifSearch.toLowerCase()) ||
                        s.email.toLowerCase().includes(notifSearch.toLowerCase())
                    )
                    .map((s) => {
                      const checked = notifRecipients.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setNotifRecipients((prev) =>
                              prev.includes(s.id)
                                ? prev.filter((id) => id !== s.id)
                                : [...prev, s.id]
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer",
                            checked
                              ? "border-indigo-500 bg-indigo-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          )}
                        >
                          {checked && <Check className="h-3 w-3" />}
                          {s.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              rows={4}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder="Write your notification message..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={sendingNotif || subAgents.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingNotif ? "Sending..." : "Send Notification"}
            </button>
          </form>
        </div>

        {/* Sub-Affiliate Pop-Up Notification (with Image) */}
        <form
          onSubmit={handleSavePopup}
          className="rounded-3xl border border-slate-200 bg-white p-6 space-y-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-emerald-500" />
                Pop-Up Notification
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Appears as a modal pop-up (with optional image) when your sub-affiliates open their dashboard or Partner Hub. Toggle ON or OFF anytime.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPopupPreview(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={popup.enabled}
                onClick={() => setPopup((p) => ({ ...p, enabled: !p.enabled }))}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer transition",
                  popup.enabled
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                <span
                  className={cn(
                    "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                    popup.enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                      popup.enabled ? "translate-x-4.5" : "translate-x-1"
                    )}
                  />
                </span>
                <span>{popup.enabled ? "Active (ON)" : "Off"}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pop-Up Headline
                </label>
                <input
                  type="text"
                  value={popup.title}
                  onChange={(e) => setPopup((p) => ({ ...p, title: e.target.value }))}
                  maxLength={120}
                  placeholder="e.g. New Promo Rates Available!"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Message
                </label>
                <textarea
                  rows={4}
                  value={popup.message}
                  onChange={(e) => setPopup((p) => ({ ...p, message: e.target.value }))}
                  maxLength={800}
                  placeholder="Write a pop-up message for your sub-affiliates..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Button Label
                  </label>
                  <input
                    type="text"
                    value={popup.buttonLabel}
                    onChange={(e) => setPopup((p) => ({ ...p, buttonLabel: e.target.value }))}
                    maxLength={40}
                    placeholder="Got it"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Button Link (Optional)
                  </label>
                  <input
                    type="text"
                    value={popup.buttonUrl}
                    onChange={(e) => setPopup((p) => ({ ...p, buttonUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Pop-Up Image (Optional)
              </label>
              <input
                ref={popupFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePopupImageUpload(file);
                }}
              />

              {popup.imageUrl ? (
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={popup.imageUrl}
                    alt="Pop-up preview"
                    className="h-44 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPopup((p) => ({ ...p, imageUrl: null }))}
                    className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingPopupImg}
                  onClick={() => popupFileRef.current?.click()}
                  className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-500 hover:border-emerald-500 hover:text-emerald-600 transition cursor-pointer"
                >
                  {uploadingPopupImg ? (
                    <Spinner className="h-6 w-6 text-emerald-600" />
                  ) : (
                    <ImagePlus className="h-7 w-7 opacity-60" />
                  )}
                  <span className="font-semibold">
                    {uploadingPopupImg ? "Uploading..." : "Click to upload image"}
                  </span>
                  <span className="text-[11px] opacity-75">PNG, JPG, WEBP, GIF · Max 5MB</span>
                </button>
              )}

              <input
                type="text"
                value={popup.imageUrl || ""}
                onChange={(e) => setPopup((p) => ({ ...p, imageUrl: e.target.value || null }))}
                placeholder="Or paste an image URL (https://...)"
                className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-[11px] font-mono outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={savingPopup}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 text-xs font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPopup ? "Saving..." : "Save Pop-Up"}
            </button>
          </div>
        </form>

        {/* Live Preview Modal */}
        {showPopupPreview && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
            onClick={() => setShowPopupPreview(false)}
          >
            <div
              className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowPopupPreview(false)}
                className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              {popup.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={popup.imageUrl} alt="Preview" className="max-h-64 w-full object-cover" />
              )}
              <div className="p-6 text-center space-y-3">
                <div className="flex justify-center">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    <Info className="h-2.5 w-2.5" />
                    From You (Main Agent)
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {popup.title || "Your Pop-Up Title"}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                  {popup.message || "Your pop-up message will appear here for your sub-affiliates."}
                </p>
                <button
                  type="button"
                  onClick={() => setShowPopupPreview(false)}
                  className="w-full h-10 rounded-xl bg-emerald-600 text-xs font-bold text-white cursor-pointer"
                >
                  {popup.buttonLabel || "Got it"}
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      )}

      {/* SECTION 3: SUB-AGENT ACCOUNT CONTROLS */}
      {section === "subagents" && (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Sub-Agent Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pause or re-enable your direct (Tier 1) sub-agents anytime.
              </p>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Search sub-agents..."
                className="h-9 w-full sm:w-64 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          {filteredSubAgents.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-400">No sub-agents found.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSubAgents.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{s.name}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Tier {s.tierLevel || 1}
                      </span>
                      {s.status === "SUSPENDED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                          <AlertTriangle className="h-3 w-3" /> Paused
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {s.email} · {s.orderCount} orders · Balance: {formatGHS(s.balance ?? 0)}
                    </p>
                  </div>

                  {s.tierLevel === 1 || !s.tierLevel ? (
                    <button
                      type="button"
                      disabled={subBusyId === s.id}
                      onClick={() => handleToggleSubAgentStatus(s)}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold shrink-0 w-fit cursor-pointer",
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
                          <PauseCircle className="h-3.5 w-3.5" /> Pause Account
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Indirect downline</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
