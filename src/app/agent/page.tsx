"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wallet,
  Users,
  Package,
  Store,
  SendHorizontal,
  ShoppingCart,
  ArrowUpRight,
  Copy,
  Check,
  Sparkles,
  TrendingUp,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { formatGHS, STATUS_META, normalizeOrderStatus, type AuthUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import { UplineAnnouncementBanner } from "@/components/affiliate/upline-announcement-banner";
import { UplinePopupModal } from "@/components/affiliate/upline-popup-modal";
import { UplinePromoCountdownBanner } from "@/components/promo/promo-countdown-banner";

interface RecentOrder {
  id: number;
  phoneNumber: string;
  network: string;
  gbAmount: number;
  amount: number;
  status: string;
  createdAt: string;
}

interface AffiliateSummary {
  affiliateCode?: string | null;
  affiliateBalance?: number;
  totalEarned?: number;
  totalReferrals?: number;
  directReferrals?: number;
  stats?: {
    totalReferrals?: number;
    directReferrals?: number;
    totalEarned?: number;
    affiliateBalance?: number;
  };
}

interface StorefrontSummary {
  slug?: string;
  storeName?: string;
  status?: string;
  isActive?: boolean;
}

export default function AgentOverviewPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [orders, setOrders] = useState<RecentOrder[]>([]);
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [affiliate, setAffiliate] = useState<AffiliateSummary | null>(null);
  const [storefront, setStorefront] = useState<StorefrontSummary | null>(null);
  const [copiedKey, setCopiedKey] = useState<"store" | "ref" | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (meRes.status === 401) {
        router.replace("/agent/login");
        return;
      }
      if (meRes.ok) {
        const meJson = await meRes.json();
        setUser(meJson.user ?? null);
      }

      const [ordersRes, affRes, storeRes] = await Promise.allSettled([
        fetch("/api/orders?pageSize=6", { cache: "no-store" }),
        fetch("/api/affiliate", { cache: "no-store" }),
        fetch("/api/storefront/settings", { cache: "no-store" }),
      ]);

      if (ordersRes.status === "fulfilled" && ordersRes.value.ok) {
        const json = await ordersRes.value.json();
        setOrders(Array.isArray(json.data) ? json.data : []);
        setTotalOrders(typeof json.total === "number" ? json.total : 0);
      }

      if (affRes.status === "fulfilled" && affRes.value.ok) {
        const json = await affRes.value.json();
        setAffiliate(json);
      }

      if (storeRes.status === "fulfilled" && storeRes.value.ok) {
        const json = await storeRes.value.json();
        setStorefront(json.storefront ?? null);
      }
    } catch {
      toast("Unable to load some dashboard details.", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopy = async (text: string, key: "store" | "ref") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast(key === "store" ? "Storefront link copied!" : "Recruitment link copied!", "success");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast("Could not copy to clipboard", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Spinner className="h-7 w-7 text-[#059669] dark:text-[#10B981]" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Loading your Partner Hub...
        </p>
      </div>
    );
  }

  const affiliateBalance =
    affiliate?.stats?.affiliateBalance ??
    affiliate?.affiliateBalance ??
    user?.affiliateBalance ??
    0;
  const totalReferrals =
    affiliate?.stats?.totalReferrals ??
    affiliate?.totalReferrals ??
    affiliate?.stats?.directReferrals ??
    affiliate?.directReferrals ??
    0;
  const totalEarned =
    affiliate?.stats?.totalEarned ?? affiliate?.totalEarned ?? 0;
  const affiliateCode = affiliate?.affiliateCode || null;
  const recruitmentUrl = affiliateCode ? `https://agent.topiphy.com/${affiliateCode}` : null;
  const storefrontUrl = storefront?.slug ? `https://buydata.topiphy.com/${storefront.slug}` : null;

  return (
    <div className="space-y-6">
      {/* Main Agent Dashboard Announcement Banner, Promo Countdown & Pop-Up (never shown on storefronts) */}
      <UplineAnnouncementBanner />
      <UplinePromoCountdownBanner />
      <UplinePopupModal />

      {/* Emerald Partner Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] p-5 sm:p-8 text-white shadow-lg shadow-emerald-900/15">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-teal-300/15 blur-3xl" />

        <div className="relative flex flex-col gap-4 sm:gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
              <span>Sub-Agent Partner Hub</span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user?.name?.split(" ")[0] || user?.username || "Partner"}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
              Send instant data bundles, manage your personal storefront, and grow your affiliate network — all from one streamlined emerald workspace.
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              href="/dashboard/buy-now"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-white px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-bold text-[#065F46] shadow-sm hover:bg-emerald-50 transition-colors whitespace-nowrap"
            >
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span>Buy Now</span>
            </Link>
            <Link
              href="/dashboard/send"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-white/30 bg-white/15 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/25 transition-colors whitespace-nowrap"
            >
              <SendHorizontal className="h-4 w-4 shrink-0" />
              <span>Bulk Buy</span>
            </Link>
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              aria-label="Refresh overview"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            </button>
          </div>
        </div>
      </section>

      {/* Stats Grid */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 sm:p-5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0B1714] min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Main Wallet
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums truncate">
                {formatGHS(user?.balance ?? 0)}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-[#059669] dark:text-[#10B981]">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <Link
            href="/dashboard/billing"
            className="mt-2 sm:mt-3 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
          >
            <span>Top up</span>
            <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          </Link>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 sm:p-5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0B1714] min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Affiliate Wallet
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums truncate">
                {formatGHS(affiliateBalance)}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-2 sm:mt-3 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            Earned:{" "}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {formatGHS(totalEarned)}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 sm:p-5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0B1714] min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Total Orders
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {totalOrders.toLocaleString()}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-[#059669] dark:text-[#10B981]">
              <Package className="h-5 w-5" />
            </div>
          </div>
          <Link
            href="/dashboard/orders"
            className="mt-2 sm:mt-3 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
          >
            <span>View orders</span>
            <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          </Link>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 sm:p-5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0B1714] min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Referrals
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-base sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {totalReferrals.toLocaleString()}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <Link
            href="/dashboard/affiliate"
            className="mt-2 sm:mt-3 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
          >
            <span>Network</span>
            <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          </Link>
        </div>
      </section>

      {/* Quick Actions & Storefront / Recruitment */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Quick Actions */}
        <div className="lg:col-span-2 rounded-2xl border border-emerald-200/80 bg-white p-5 sm:p-6 dark:border-emerald-900/60 dark:bg-[#0B1714]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Quick Actions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jump straight into your daily partner tools
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              href="/dashboard/buy-now"
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-[#07110E] dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50 transition-all"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-xs">
                <ShoppingCart className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Buy Now Cart</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Quick single &amp; cart checkout
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </Link>

            <Link
              href="/dashboard/send"
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-[#07110E] dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50 transition-all"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white shadow-xs">
                <SendHorizontal className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Bulk Buy</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Dispatch multiple bundles fast
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </Link>

            <Link
              href="/dashboard/affiliate"
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-[#07110E] dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50 transition-all"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-[#059669] dark:bg-emerald-400/15 dark:text-[#10B981]">
                <Users className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Affiliate Wallet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Track downlines &amp; withdraw
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </Link>

            <Link
              href="/dashboard/mtn-verification"
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-[#07110E] dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50 transition-all"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600/15 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">MTN Verification</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Verify numbers before dispatch
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </Link>
          </div>
        </div>

        {/* Storefront & Recruitment Links Card */}
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 sm:p-6 dark:border-emerald-900/60 dark:bg-[#0B1714] flex flex-col justify-between gap-5">
          {/* My Storefront */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-[#059669] dark:text-[#10B981]" />
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  My Storefront
                </h2>
              </div>
              {storefront?.status === "ENABLED" && storefront.isActive !== false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live
                </span>
              )}
            </div>

            {storefrontUrl ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 dark:border-emerald-800/70 dark:bg-emerald-950/50">
                  <span className="flex-1 truncate font-mono text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                    buydata.topiphy.com/{storefront?.slug}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(storefrontUrl, "store")}
                    aria-label="Copy storefront link"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 hover:bg-emerald-100 dark:bg-[#07110E] dark:text-emerald-300 transition-colors cursor-pointer"
                  >
                    {copiedKey === "store" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <a
                    href={storefrontUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open storefront"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 hover:bg-emerald-100 dark:bg-[#07110E] dark:text-emerald-300 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                <Link
                  href="/dashboard/storefront"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
                >
                  <span>Customize storefront &amp; prices</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/30">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Set up your storefront to sell directly to customers.
                </p>
                <Link
                  href="/dashboard/storefront"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline dark:text-[#10B981]"
                >
                  <span>Launch Storefront</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Recruitment Link */}
          <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-emerald-900/50">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Invite Sub-Agents
              </h3>
            </div>
            {recruitmentUrl ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-emerald-900/70 dark:bg-[#07110E]">
                <span className="flex-1 truncate font-mono text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  agent.topiphy.com/{affiliateCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(recruitmentUrl, "ref")}
                  aria-label="Copy recruitment link"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#059669] text-white hover:bg-[#047857] transition-colors cursor-pointer"
                >
                  {copiedKey === "ref" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            ) : (
              <Link
                href="/dashboard/affiliate"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
              >
                <span>View your affiliate invite code</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Recent Orders */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white dark:border-emerald-900/60 dark:bg-[#0B1714] overflow-hidden">
        <div className="flex items-center justify-between border-b border-emerald-100 px-5 py-4 sm:px-6 dark:border-emerald-900/50">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#059669] dark:text-[#10B981]" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Orders
            </h2>
          </div>
          <Link
            href="/dashboard/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline dark:text-[#10B981]"
          >
            <span>View all</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center px-4">
            <Package className="h-8 w-8 text-emerald-500/50" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No orders yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Place your first data bundle order using Bulk Buy or Buy Now Cart.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden dark:divide-emerald-900/40">
              {orders.map((order) => {
                const normStatus = normalizeOrderStatus(order.status);
                const meta = STATUS_META[normStatus] ?? STATUS_META[order.status] ?? {
                  label: order.status,
                  className: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
                  dot: "bg-slate-400",
                };
                return (
                  <div key={order.id} className="px-4 py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {order.phoneNumber}
                      </span>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          meta.className
                        )}
                      >
                        <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {order.network} · <span className="font-mono">{order.gbAmount} GB</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatGHS(order.amount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-emerald-900/40 dark:bg-[#07110E]/60 dark:text-slate-400">
                    <th className="px-5 py-3">Recipient</th>
                    <th className="px-4 py-3">Network</th>
                    <th className="px-4 py-3">Bundle</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-900/40">
                  {orders.map((order) => {
                    const normStatus = normalizeOrderStatus(order.status);
                    const meta = STATUS_META[normStatus] ?? STATUS_META[order.status] ?? {
                      label: order.status,
                      className: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
                      dot: "bg-slate-400",
                    };
                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-colors"
                      >
                        <td className="px-5 py-3 font-mono font-semibold text-slate-900 dark:text-white">
                          {order.phoneNumber}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200">
                          {order.network}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {order.gbAmount} GB
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatGHS(order.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                              meta.className
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
