"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Send,
  ClipboardList,
  Wallet,
  Share2,
  Store,
  ShieldCheck,
  Gift,
  Download,
  MessageSquare,
  Code2,
  Search,
  CheckCircle2,
  Circle,
  ArrowRight,
  Lightbulb,
  BookOpen,
  ChevronDown,
  ChevronUp,
  PlaySquare,
} from "lucide-react";
import { cn } from "@/lib/utils";

type GuideCategory = "ALL" | "BUYING" | "EARNING" | "STOREFRONT" | "TOOLS";

interface GuideStep {
  title: string;
  body: string;
  visualTag?: string;
}

interface GuideItem {
  id: string;
  title: string;
  category: Exclude<GuideCategory, "ALL">;
  href: string;
  ctaLabel: string;
  readTime: string;
  accent: string;
  icon: React.ElementType;
  summary: string;
  mockup: string[];
  steps: GuideStep[];
  tip: string;
}

const GUIDES: GuideItem[] = [
  {
    id: "buy-now",
    title: "Buy Now & Free Data Redemption",
    category: "BUYING",
    href: "/dashboard/buy-now",
    ctaLabel: "Open Buy Now",
    readTime: "2 min",
    accent: "from-indigo-600 to-violet-600",
    icon: ShoppingBag,
    summary: "Purchase single bundles straight through Paystack/Moolre or redeem Spin & Win Free Data codes.",
    mockup: ["[MTN]  [Telecel]  [AT iShare]  [AT Big Time]", "Recipient: 0241234567  ✓ Name Verified", "[ Free Data ]   [ + Add to Cart ]   [ Pay ]"],
    steps: [
      { title: "Choose a network & bundle", body: "Tap MTN, Telecel, AT iShare, or AT Big Time, then tap the GB bundle card you want to buy.", visualTag: "Network Tabs" },
      { title: "Enter the recipient number", body: "Type the 10-digit Ghana number. Our system verifies the network and MoMo account name automatically.", visualTag: "Auto-Check" },
      { title: "Pay via Cart Checkout", body: "Add one or multiple bundles to your cart and complete payment via Paystack/Moolre (never deducted from your Main Wallet).", visualTag: "Cart" },
      { title: "Redeem a Free Data code", body: "Tap the green Free Data button in the Buy Now header, paste your code (e.g. FREE-1G-...), enter the phone number, and submit.", visualTag: "Free Data" },
    ],
    tip: "AT Big Time and AT iShare both use AirtelTigo numbers — you won't get a mismatch warning between them.",
  },
  {
    id: "bulk-order",
    title: "Bulk Order (Batch Dispatch)",
    category: "BUYING",
    href: "/dashboard/send",
    ctaLabel: "Open Bulk Order",
    readTime: "3 min",
    accent: "from-blue-600 to-cyan-600",
    icon: Send,
    summary: "Send dozens or hundreds of data bundles at once using your Main Wallet balance.",
    mockup: ["0241234567 5", "0551234567 10", "Total: 2 orders · GHS 42.00  [ Send Batch ]"],
    steps: [
      { title: "Paste numbers or upload a file", body: "Enter one order per line (phone number + GB size), or import a CSV/Excel spreadsheet.", visualTag: "Paste / CSV" },
      { title: "Preview parsed rows", body: "Check for invalid numbers, duplicates, or blacklisted numbers before confirming.", visualTag: "Preview" },
      { title: "Confirm & dispatch", body: "Ensure your Main Wallet balance covers the total cost, then click Submit Batch to queue delivery.", visualTag: "Submit" },
    ],
    tip: "Fund your Main Wallet first on Billing so large bulk orders go through smoothly in one click.",
  },
  {
    id: "orders",
    title: "Orders Tracking & Excel Export",
    category: "BUYING",
    href: "/dashboard/orders",
    ctaLabel: "Open Orders",
    readTime: "2 min",
    accent: "from-slate-700 to-slate-900",
    icon: ClipboardList,
    summary: "Track delivery statuses in real time and export clean 2-sheet Excel reports.",
    mockup: ["Filters: [ Date ] [ Network ] [ Status ]", "#1042  0241234567  MTN 5GB  ● DELIVERED", "[ Export Excel ]  ->  Summary + Details"],
    steps: [
      { title: "Filter your orders", body: "Use the date picker, network selector, and status filter to quickly locate any order.", visualTag: "Filters" },
      { title: "Check live order statuses", body: "Orders move from PENDING -> PROCESSING -> DELIVERED. Any order that cannot be completed is clearly flagged.", visualTag: "Status" },
      { title: "Export to Excel", body: "Click Export Excel, select your options in the popup, and download a formatted 2-sheet workbook (Summary + Order Details).", visualTag: "Export" },
    ],
    tip: "Save weekly Excel exports to easily reconcile your sales and customer payouts.",
  },
  {
    id: "wallet",
    title: "Wallet, Billing & Main Transfers",
    category: "EARNING",
    href: "/dashboard/billing",
    ctaLabel: "Open Billing",
    readTime: "2 min",
    accent: "from-emerald-600 to-teal-600",
    icon: Wallet,
    summary: "Top up your Main Wallet instantly and understand how Main Wallet Transfer exceptions work.",
    mockup: ["AVAILABLE BALANCE: GHS 1,218.70", "[ Transfer ]   [ + Top up ]", "Storefront -> Store Wallet  |  No Store -> OTP MoMo"],
    steps: [
      { title: "Instant top-up", body: "Tap + Top up on your balance card (or open Billing), enter an amount, and pay via Paystack/Moolre.", visualTag: "+ Top up" },
      { title: "Track every transaction", body: "Visit Transactions to view all credits, order deductions, refunds, and transfers with references.", visualTag: "Ledger" },
      { title: "Main Wallet Transfer (when enabled)", body: "If enabled for your account, tap Transfer beside + Top up. Store owners move their full balance to Storefront Wallet; non-store users verify via SMS OTP to request a MoMo payout.", visualTag: "Exception" },
    ],
    tip: "Keep enough Main Wallet balance for Bulk Orders, and withdraw profits from your Storefront or Affiliate wallet.",
  },
  {
    id: "affiliate",
    title: "Affiliate Network & Sub-Agents",
    category: "EARNING",
    href: "/dashboard/affiliate",
    ctaLabel: "Open Affiliate Network",
    readTime: "4 min",
    accent: "from-emerald-700 to-green-600",
    icon: Share2,
    summary: "Recruit sub-agents, set wholesale & promo pricing, send pop-ups, and earn 3-tier commissions.",
    mockup: ["Link: agent.topiphy.com/YOURCODE  [ Copy ]", "[ Pricing & Promo ] [ Announcements & Alerts ]", "Pop-Up Notification: [ ON ] + Upload Image"],
    steps: [
      { title: "Share your invite link", body: "Copy your personal recruitment link and share it — anyone who signs up becomes your Tier 1 sub-agent.", visualTag: "Referral" },
      { title: "Configure Pricing & Promo Profile", body: "Set custom prices above your cost, enable/disable Promo Pricing, freeze or hide packages, and pick All or Selected sub-agents.", visualTag: "Promos" },
      { title: "Send Announcements & Pop-Ups", body: "Under Announcements & Alerts, publish a dashboard banner, send bell alerts, or create a Pop-Up Notification with an image for your sub-agents.", visualTag: "Pop-Up" },
      { title: "Withdraw your commissions", body: "Transfer Affiliate earnings instantly to Main/Storefront Wallet (0% fee) or request a MoMo payout.", visualTag: "Withdraw" },
    ],
    tip: "Affiliate announcements and pop-ups appear only on your sub-agents' dashboards — never on customer storefronts.",
  },
  {
    id: "storefront",
    title: "My Storefront (Prices, Pop-Ups & Domains)",
    category: "STOREFRONT",
    href: "/dashboard/storefront",
    ctaLabel: "Open My Storefront",
    readTime: "5 min",
    accent: "from-violet-600 to-purple-600",
    icon: Store,
    summary: "Run your own branded data shop with custom prices, bulk hide/show, pop-ups, blacklist, and custom domain.",
    mockup: ["[ Bulk Hide (3) ] [ Show (3) ] [ Promo Pricing ]", "Notifications -> Marquee + Pop-Up Image", "Blacklist -> Block numbers on YOUR store only"],
    steps: [
      { title: "Set prices & Bulk Hide/Show", body: "Open Storefront -> Products to set selling prices, apply batch markups, or check multiple packages and click Bulk Hide / Show.", visualTag: "Products" },
      { title: "Turn on Promo Pricing", body: "Use the Promo Pricing profile card (OFF by default) to override your store prices during flash sales.", visualTag: "Promo" },
      { title: "Add Notifications & Pop-Ups", body: "Open the Notifications tab to edit your marquee banner and upload an image for a visitor pop-up modal.", visualTag: "Pop-Ups" },
      { title: "Manage your Storefront Blacklist", body: "Open the Blacklist tab to block problem numbers from ordering on your storefront only.", visualTag: "Blacklist" },
      { title: "Connect a Custom Domain", body: "Follow the downloadable PDF guide to point DNS in Cloudflare, confirm the prompt, and verify for automatic SSL.", visualTag: "Domain" },
    ],
    tip: "Check your Pending Clearance vs Available Earnings inside Storefront Wallet before requesting a MoMo payout.",
  },
  {
    id: "mtn-verify",
    title: "MTN Number Verification",
    category: "TOOLS",
    href: "/dashboard/mtn-verification",
    ctaLabel: "Open MTN Verification",
    readTime: "2 min",
    accent: "from-amber-500 to-orange-600",
    icon: ShieldCheck,
    summary: "Check whether MTN numbers are verified before submitting high-volume orders.",
    mockup: ["Enter MTN number: 0241234567  [ Verify ]", "● Verified -> All bundle sizes allowed", "● Unverified -> Follows max GB limit"],
    steps: [
      { title: "Enter single or bulk numbers", body: "Check one number quickly or paste a list before placing large orders.", visualTag: "Check" },
      { title: "Review verification result", body: "Verified numbers can receive any MTN bundle size; unverified numbers are capped or queued based on active gateway settings.", visualTag: "Status" },
    ],
    tip: "Always check unverified numbers in advance when fulfilling urgent customer requests.",
  },
  {
    id: "spin",
    title: "Spin & Win (Daily Free Data)",
    category: "TOOLS",
    href: "/dashboard/spin",
    ctaLabel: "Open Spin & Win",
    readTime: "1 min",
    accent: "from-pink-600 to-rose-600",
    icon: Gift,
    summary: "Spin the reward wheel once every day to win 1 GB or 2 GB Free Data codes.",
    mockup: ["[ No Win ] [ 1 GB ] [ 2 GB ] [ No Win ]", "[ Spin Now (Free) ]  ->  FREE-1G-A8K3M9Q2", "Copy Code -> Redeem on Buy Now"],
    steps: [
      { title: "Spin once per day", body: "Open Spin & Win and tap Spin Now (Free). Every account gets 1 free spin every day (resets at midnight UTC).", visualTag: "Daily" },
      { title: "Copy your winning code", body: "If you land on 1 GB or 2 GB, copy your unique single-use code right away (also saved under My Won Codes).", visualTag: "Code" },
      { title: "Redeem on Buy Now", body: "Go to Buy Now -> Free Data, enter the code and recipient phone number, and your free data is dispatched!", visualTag: "Redeem" },
    ],
    tip: "Codes expire after 30 days and can only be redeemed once — keep them private until you use them.",
  },
  {
    id: "install-app",
    title: "Install Toppify App (Android, iOS & Desktop)",
    category: "TOOLS",
    href: "/dashboard",
    ctaLabel: "Go to Dashboard",
    readTime: "1 min",
    accent: "from-sky-600 to-indigo-600",
    icon: Download,
    summary: "Add Toppify to your phone or computer home screen for a fast, full-screen browser app experience.",
    mockup: ["[ Toppify ] Install App   [ Install ]", "Android: Tap Install -> Confirm", "iPhone Safari: Share -> Add to Home Screen"],
    steps: [
      { title: "Tap the Install App banner", body: "Look for the persistent Install App popup at the bottom of your screen.", visualTag: "Banner" },
      { title: "Android / Desktop Chrome or Edge", body: "Tap Install and confirm the browser prompt — the Toppify icon appears right on your home screen or app drawer.", visualTag: "Android/PC" },
      { title: "iPhone / iPad (Safari)", body: "Tap the Share icon at the bottom of Safari -> scroll down -> tap Add to Home Screen -> tap Add.", visualTag: "iOS" },
    ],
    tip: "Installed mode removes the browser address bar and gives you quick shortcuts to Buy Now, Orders, and Spin & Win.",
  },
  {
    id: "support",
    title: "Order Reports & Support Chat",
    category: "TOOLS",
    href: "/dashboard/not-received",
    ctaLabel: "Open Order Reports",
    readTime: "2 min",
    accent: "from-teal-600 to-emerald-700",
    icon: MessageSquare,
    summary: "Report missing bundles and chat live with staff using images, emojis, and multi-line messages.",
    mockup: ["[ Report Not Received ] -> Attach Order ID", "Support Chat: [ Emoji ] [ Image ] [ Send ]"],
    steps: [
      { title: "File a Not Received report", body: "Open Order Reports if a delivered order hasn't arrived and provide the order ID and recipient number.", visualTag: "Report" },
      { title: "Use live Support Chat", body: "Tap the chat bubble in the bottom corner to send text, emojis, multi-line details, or screenshots directly to staff.", visualTag: "Chat" },
    ],
    tip: "Always include your Order ID (e.g. #1042) and phone number so support can resolve your ticket faster.",
  },
  {
    id: "api",
    title: "Developer API & Automation",
    category: "STOREFRONT",
    href: "/dashboard/api",
    ctaLabel: "Open API Portal",
    readTime: "3 min",
    accent: "from-zinc-700 to-indigo-800",
    icon: Code2,
    summary: "Connect your own website or app to Toppify using secure API keys and webhooks.",
    mockup: ["POST /v1/orders  { network, phone, gb }", "Authorization: Bearer tpk_live_xxxxx"],
    steps: [
      { title: "Generate an API key", body: "Open the API page to apply for or generate your live API key.", visualTag: "Keys" },
      { title: "Review API Docs", body: "Follow the interactive documentation at /dashboard/api-docs for balance, packages, order placement, and webhook verification.", visualTag: "Docs" },
    ],
    tip: "Never share your live secret API key in public repositories or frontend browser code.",
  },
];

const CATEGORIES: { key: GuideCategory; label: string }[] = [
  { key: "ALL", label: "All Guides" },
  { key: "BUYING", label: "Buying & Orders" },
  { key: "EARNING", label: "Wallet & Affiliate" },
  { key: "STOREFRONT", label: "Storefront & API" },
  { key: "TOOLS", label: "Tools & App" },
];

const STORAGE_KEY = "toppify_guide_completed_v1";

export default function UserGuidePage() {
  const [mode, setMode] = useState<"interactive" | "videos">("interactive");
  const [category, setCategory] = useState<GuideCategory>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string>("buy-now");
  const [completed, setCompleted] = useState<string[]>([]);
  const [videos, setVideos] = useState<
    Array<{
      id: string;
      title: string;
      youtubeUrl: string;
      videoId: string;
      description: string;
      category: string;
      createdAt: string;
    }>
  >([]);
  const [videosLoading, setVideosLoading] = useState(false);

  useEffect(() => {
    setVideosLoading(true);
    fetch("/api/guide/videos", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.videos)) setVideos(json.videos);
      })
      .catch(() => null)
      .finally(() => setVideosLoading(false));
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCompleted(parsed);
      }
    } catch {}
  }, []);

  const toggleCompleted = (id: string) => {
    setCompleted((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GUIDES.filter((g) => {
      if (category !== "ALL" && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.tip.toLowerCase().includes(q) ||
        g.steps.some(
          (s) => s.title.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)
        )
      );
    });
  }, [category, search]);

  const progressPct = Math.round((completed.length / GUIDES.length) * 100);

  return (
    <div className="max-w-5xl mx-auto space-y-5 p-4 sm:p-6">
      {/* Top 2-Option Switcher: Interactive Tutorials | Short Video Guides */}
      <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setMode("interactive")}
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer",
            mode === "interactive"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          )}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          <span className="truncate">Interactive Tutorials</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("videos")}
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer",
            mode === "videos"
              ? "bg-rose-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          )}
        >
          <PlaySquare className="h-4 w-4 shrink-0" />
          <span className="truncate">
            Short Video Guides{videos.length > 0 ? ` (${videos.length})` : ""}
          </span>
        </button>
      </div>

      {mode === "videos" ? (
        <div className="space-y-5">
          <div className="rounded-3xl bg-gradient-to-br from-rose-600 via-pink-600 to-indigo-700 p-6 sm:p-8 text-white shadow-xl space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              <PlaySquare className="h-3.5 w-3.5" />
              Short Video Guides
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Watch Quick How-To Videos
            </h1>
            <p className="text-xs sm:text-sm text-rose-50/90 max-w-2xl">
              Short step-by-step video walkthroughs covering key features on Toppify.
            </p>
          </div>

          {videosLoading ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 text-center text-xs text-slate-400">
              Loading video guides...
            </div>
          ) : videos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 px-4 text-center space-y-2">
              <PlaySquare className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No video guides uploaded yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Check back soon — or switch to <strong>Interactive Tutorials</strong> for step-by-step guides.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
                >
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {v.title}
                    </h2>
                    <span className="shrink-0 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      {v.category}
                    </span>
                  </div>
                  <div className="aspect-video w-full bg-slate-950">
                    <iframe
                      src={`https://www.youtube.com/embed/${v.videoId}`}
                      title={v.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                  {v.description && (
                    <p className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {v.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-600 p-6 sm:p-8 text-white shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              <BookOpen className="h-3.5 w-3.5" />
              Interactive Tutorial &amp; Guide
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Learn Every Feature on Toppify
            </h1>
            <p className="text-xs sm:text-sm text-indigo-50/90 max-w-2xl">
              Step-by-step visual walkthroughs for Buy Now, Bulk Orders, Storefronts, Affiliate Networks, Spin &amp; Win, Wallet &amp; Billing, MTN Verification, and Installing the App.
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-xs px-4 py-3 text-center shrink-0 min-w-[130px]">
            <p className="text-[10px] font-bold uppercase tracking-wider opacity-85">Your Progress</p>
            <p className="font-mono text-2xl font-black">
              {completed.length}/{GUIDES.length}
            </p>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-300 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Search & Category Pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer",
                category === c.key
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tutorials..."
            className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Guide Cards */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-xs text-slate-400">
            No tutorials match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          filtered.map((guide) => {
            const Icon = guide.icon;
            const isOpen = expandedId === guide.id;
            const isDone = completed.includes(guide.id);

            return (
              <div
                key={guide.id}
                className={cn(
                  "rounded-3xl border bg-white dark:bg-slate-900 overflow-hidden shadow-sm transition",
                  isDone
                    ? "border-emerald-300/80 dark:border-emerald-800/70"
                    : "border-slate-200 dark:border-slate-800"
                )}
              >
                {/* Header Row */}
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? "" : guide.id)}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-sm",
                        guide.accent
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          {guide.title}
                        </h2>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          {guide.readTime}
                        </span>
                        {isDone && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Done
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {guide.summary}
                      </p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-5 w-5 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" />
                  )}
                </button>

                {/* Expanded Visual Tutorial */}
                {isOpen && (
                  <div className="border-t border-slate-100 dark:border-slate-800 p-5 sm:p-6 space-y-5 bg-slate-50/40 dark:bg-slate-950/30">
                    {/* Visual Mini-UI Preview */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-inner space-y-1.5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                          <BookOpen className="h-3 w-3" /> Quick Visual Map
                        </span>
                        <div className="flex gap-1">
                          <span className="h-2 w-2 rounded-full bg-rose-400/70" />
                          <span className="h-2 w-2 rounded-full bg-amber-400/70" />
                          <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
                        </div>
                      </div>
                      {guide.mockup.map((line, i) => (
                        <div
                          key={i}
                          className="rounded-lg bg-white/10 px-3 py-1.5 font-mono text-[11px] text-emerald-200 overflow-x-auto"
                        >
                          {line}
                        </div>
                      ))}
                    </div>

                    {/* Numbered Steps */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {guide.steps.map((step, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-black text-white">
                                {idx + 1}
                              </span>
                              {step.title}
                            </span>
                            {step.visualTag && (
                              <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-700 dark:text-indigo-300 shrink-0">
                                {step.visualTag}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-8">
                            {step.body}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Tip Box */}
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 dark:border-amber-700/50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                      <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                      <span>
                        <strong>Pro Tip:</strong> {guide.tip}
                      </span>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleCompleted(guide.id)}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer",
                          isDone
                            ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        )}
                      >
                        {isDone ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                          </>
                        ) : (
                          <>
                            <Circle className="h-3.5 w-3.5" /> Mark as Done
                          </>
                        )}
                      </button>

                      <Link
                        href={guide.href}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-bold text-white transition"
                      >
                        <span>{guide.ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      </>
      )}
    </div>
  );
}
