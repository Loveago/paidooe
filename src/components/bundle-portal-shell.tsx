"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Zap,
  ShoppingCart,
  ClipboardList,
  Users,
  Package,
  Wallet,
  ArrowLeftRight,
  ShieldCheck,
  Code2,
  Store,
  BarChart3,
  Shield,
  Search,
  Sun,
  Moon,
  Headphones,
  Menu,
  X,
  LogOut,
  Share2,
  Plus,
  Clock,
  HelpCircle,
  Gift,
  BookOpen,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { useTheme } from "next-themes";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { AnnouncementBar } from "@/components/announcement-bar";
import { PopupAnnouncementModal, type PopupAnnouncementData } from "@/components/popup-announcement-modal";
import { UserWalkthrough, TourLauncherButton } from "@/components/onboarding/user-walkthrough";
import { SystemChatWidget } from "@/components/chat/system-chat-widget";
import { cn } from "@/lib/utils";
import { formatGHS } from "@/lib/types";
import { MainWalletTransferButton } from "@/components/wallet/main-wallet-transfer-modal";
import { PromoCodeBanner } from "@/components/orders/promo-code-banner";
import { NumberFilteringBanner } from "@/components/mtn/number-filtering-banner";
import type { AuthUser } from "@/lib/types";

interface BundlePortalShellProps {
  user: AuthUser;
  children: React.ReactNode;
  announcement?: string | null;
  offlineNotice?: string | null;
  popupAnnouncement?: PopupAnnouncementData | null;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/buy-now", label: "Buy Bundle", icon: Zap },
  { href: "/dashboard/send", label: "Bulk Order", icon: ShoppingCart },
  { href: "/dashboard/spin", label: "Spin & Win", icon: Gift },
  { href: "/dashboard/orders", label: "Orders", icon: ClipboardList },
  { href: "/dashboard/customers", label: "Customers", icon: Users },
  { href: "/dashboard/packages", label: "Products", icon: Package },
  { href: "/dashboard/billing", label: "Wallet & Billing", icon: Wallet },
  { href: "/dashboard/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/dashboard/mtn-verification", label: "MTN Verification", icon: ShieldCheck },
  { href: "/dashboard/afa", label: "AFA Registration", icon: ShieldCheck },
  { href: "/dashboard/api", label: "API", icon: Code2 },
  { href: "/dashboard/storefront", label: "Storefront", icon: Store },
  { href: "/dashboard/affiliate", label: "Affiliate Network", icon: Share2 },
  { href: "/dashboard/reports", label: "Reports", icon: BarChart3 },
  { href: "/dashboard/guide", label: "Guide & Tutorials", icon: BookOpen },
  { href: "/admin", label: "Admin Center", icon: Shield, adminOnly: true },
];

const BOTTOM_NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/send", label: "Bulk", icon: ShoppingCart },
  { href: "/dashboard/orders", label: "Orders", icon: ClipboardList },
  { href: "/dashboard/billing", label: "Wallet", icon: Wallet },
];

export function BundlePortalShell({ user, announcement, offlineNotice, popupAnnouncement, children }: BundlePortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isAdmin = user.role === "ADMIN" || user.role === "MANAGER";

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    return true;
  });

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      router.push("/login");
    }
  };

  const getUserInitials = (name?: string, email?: string) => {
    if (name) {
      const parts = name.trim().split(" ");
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return "CC";
  };

  const isDarkMode = mounted && (resolvedTheme === "dark" || theme === "dark");

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col font-sans transition-colors duration-200 antialiased selection:bg-[#4F46E5] selection:text-white">
      <PopupAnnouncementModal announcement={popupAnnouncement} />

      {/* ── STICKY TOP CHROME (ANNOUNCEMENT BAR + 56px TOPBAR) ────────────── */}
      <div className="sticky top-0 z-30 w-full">
        {/* Global Announcement Bar */}
        {announcement && <AnnouncementBar text={announcement} />}

        {/* 56px Topbar */}
        <header className="relative h-14 border-b border-[#E2E8F0] dark:border-[#252B3B] bg-white/95 dark:bg-[#11141D]/95 backdrop-blur-md flex items-center justify-between gap-2 px-2.5 sm:px-4 lg:px-5 w-full max-w-full before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-gradient-to-r before:from-[#4F46E5] before:via-[#5B52EC] before:to-[#6366F1]">
        {/* Left: Mobile trigger & Brand */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-1.5 -ml-1 rounded-lg text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] shrink-0 transition-colors"
            aria-label="Toggle navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandLogo
            size="sm"
            showTagline={true}
            taglineClassName="hidden sm:block"
            className="shrink min-w-0"
            href="/dashboard"
          />
        </div>

        {/* Center: ⌘K Search Bar */}
        <div className="hidden md:flex items-center max-w-md w-full mx-6">
          <div className="relative w-full">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] dark:text-[#94A3B8] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bundles, orders, or customers..."
              className="w-full h-9 bg-[#F1F5F9] dark:bg-[#1A1F2C] border border-[#E2E8F0] dark:border-[#252B3B] rounded-lg pl-8 pr-11 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] transition-colors"
            />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] bg-white dark:bg-[#11141D] border border-[#E2E8F0] dark:border-[#252B3B] text-[#475569] dark:text-[#94A3B8] px-1.5 py-0.5 rounded font-mono pointer-events-none">
              ⌘K
            </kbd>
          </div>
        </div>

        {/* Right: Desktop Balance + Top Up, Tour, Notifications, Theme Pill, User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Monospace Balance Pill + Top Up (Desktop) */}
          <div className="hidden lg:flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] overflow-hidden shrink-0">
            <Link
              href="/dashboard/billing"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F8FAFC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
              title="Wallet Balance"
            >
              <Wallet className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1] shrink-0" />
              <span>{formatGHS(user.balance || 0)}</span>
            </Link>
            <Link
              href="/dashboard/billing"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-[#4F46E5] to-[#6366F1] hover:from-[#4338CA] hover:to-[#4F46E5] text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
              title="Top Up Wallet"
            >
              <Plus className="h-3 w-3 shrink-0" />
              <span>Top Up</span>
            </Link>
          </div>

          {/* Interactive Tour Launcher (Desktop) */}
          <TourLauncherButton className="hidden lg:flex" />

          {/* Notification Center */}
          <NotificationCenter user={user} admin={isAdmin} announcement={announcement} />

          {/* Theme Toggle Pill (Sun / Moon) — visible on both mobile & desktop */}
          {mounted && (
            <div
              className="flex items-center rounded-full border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-0.5 shrink-0"
              role="group"
              aria-label="Theme toggle"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-label="Switch to Light Mode"
                title="Light Mode"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer",
                  !isDarkMode
                    ? "bg-[#FEF3C7] text-[#D97706] shadow-xs"
                    : "text-[#64748B] hover:text-[#F8FAFC]"
                )}
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-label="Switch to Dark Mode"
                title="Dark Mode"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer",
                  isDarkMode
                    ? "bg-[#4F46E5]/20 text-[#818CF8] shadow-xs"
                    : "text-[#94A3B8] hover:text-[#0F172A]"
                )}
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* User Profile Menu (Desktop) */}
          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[#E2E8F0] dark:border-[#252B3B]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:pointer-events-none shrink-0"
              title="View account"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#6366F1] text-white font-bold text-xs shadow-xs">
                {getUserInitials(user.name, user.email)}
              </div>
            </button>

            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-tight max-w-[110px] truncate">
                  {user.username || user.name || "Account"}
                </span>
                <span className="rounded-md bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8] border border-[#4F46E5]/20 dark:border-[#6366F1]/30 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                  {user.role}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="flex p-1.5 rounded-lg text-[#475569] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] hover:bg-[#DC2626]/10 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      </div>

      {/* ── BODY: 240px SIDEBAR + CONTENT ─────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* DESKTOP SIDEBAR (240px / w-60) */}
        <aside className="hidden lg:flex flex-col w-60 border-r border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] shrink-0 overflow-y-auto p-3 space-y-5">
          {/* Main Navigation List */}
          <nav className="space-y-0.5">
            {visibleNavItems.map((item) => {
              const isActive =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors group",
                    isActive
                      ? "bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8] font-semibold ring-1 ring-[#4F46E5]/15 dark:ring-[#6366F1]/25"
                      : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C]"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gradient-to-b from-[#4F46E5] to-[#0D9488] dark:from-[#6366F1] dark:to-[#14B8A6]" />
                  )}
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isActive
                        ? "text-[#4F46E5] dark:text-[#14B8A6]"
                        : "text-[#475569] dark:text-[#94A3B8] group-hover:text-[#0F172A] dark:group-hover:text-[#F8FAFC]"
                    )}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Toppify Support & Status Footer */}
          <div className="mt-auto pt-3 space-y-2.5 border-t border-[#E2E8F0] dark:border-[#252B3B]">
            <Link
              href="/admin/chat"
              className="group flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1]">
                  <Headphones className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Toppify Support</div>
                  <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">24/7 Dispatch Desk</div>
                </div>
              </div>
              <span className="text-xs text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all">
                →
              </span>
            </Link>

            <div className="flex items-center justify-between px-2 py-1 text-[10px] text-[#475569] dark:text-[#94A3B8]">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                <span>All Networks Operational</span>
              </span>
              <span className="font-mono">GMT</span>
            </div>
          </div>
        </aside>

        {/* MOBILE DRAWER */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden animate-in fade-in duration-200">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative flex flex-col w-[85%] max-w-xs bg-white dark:bg-[#11141D] border-r border-[#E2E8F0] dark:border-[#252B3B] p-4 space-y-4 z-10 overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-[#252B3B]">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] p-1 rounded-lg"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* User Account Brief */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#6366F1] text-white font-bold text-xs shadow-xs">
                  {getUserInitials(user.name, user.email)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {user.name || "Account"}
                    </p>
                    <span className="rounded-md bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0">
                      {user.role}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-[#4F46E5] dark:text-[#6366F1] font-semibold mt-0.5">
                    {formatGHS(user.balance || 0)}
                  </p>
                </div>
              </div>

              <nav className="space-y-0.5">
                {visibleNavItems.map((item) => {
                  const isActive =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname.startsWith(item.href);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium min-h-[42px]",
                        isActive
                          ? "bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8] font-semibold"
                          : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C]"
                      )}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gradient-to-b from-[#4F46E5] to-[#0D9488] dark:from-[#6366F1] dark:to-[#14B8A6]" />
                      )}
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#252B3B] mt-auto space-y-1">
                {mounted && (
                  <button
                    type="button"
                    onClick={() => setTheme(isDarkMode ? "light" : "dark")}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      {isDarkMode ? <Moon className="h-4 w-4 text-[#6366F1]" /> : <Sun className="h-4 w-4 text-[#0D9488]" />}
                      <span>{isDarkMode ? "Dark Mode" : "Light Mode"}</span>
                    </span>
                    <span className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Switch</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:bg-[#DC2626]/10 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
                <div className="pt-2 text-center text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Toppify Telecom Platform
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MAIN PAGE VIEWPORT */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 lg:p-6 pb-28 lg:pb-6 flex flex-col justify-between w-full max-w-full">
          <div className="max-w-7xl mx-auto space-y-5 w-full">
            {/* ── MOBILE ACCOUNT & BALANCE STRIP (matches reference layout) ── */}
            <div className="lg:hidden space-y-2.5">
              {/* Row 1: User Pill + Tour + Sign Out */}
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard/profile"
                  className="flex items-center gap-2.5 flex-1 min-w-0 rounded-full border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] pl-1.5 pr-3 py-1.5 shadow-xs"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4F46E5] to-[#6366F1] text-white font-bold text-xs">
                    {getUserInitials(user.name, user.email)}
                  </div>
                  <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate flex-1">
                    {user.username || user.name || "Account"}
                  </span>
                  <span className="rounded-full bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                    {user.role}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("open-user-walkthrough"))}
                  className="flex h-11 items-center gap-1.5 rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-300 shrink-0 cursor-pointer"
                >
                  <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Tour</span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] text-[#475569] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] shrink-0 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>

              {/* Row 2: Available Balance Card + Top Up Pill */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] px-3.5 py-3 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8]">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                      Available Balance
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {formatGHS(user.balance || 0)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <MainWalletTransferButton />
                  <Link
                    href="/dashboard/billing"
                    className="inline-flex items-center gap-1 rounded-full border border-[#4F46E5]/25 dark:border-[#6366F1]/35 bg-[#4F46E5]/8 dark:bg-[#6366F1]/15 hover:bg-[#4F46E5]/15 px-3.5 py-2 text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8] shrink-0 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Top up</span>
                  </Link>
                </div>
              </div>
            </div>

            {offlineNotice && (
              <div className="flex items-start gap-3 rounded-xl border border-[#D97706]/35 bg-[#D97706]/10 px-4 py-3 text-xs text-[#92400E] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/10 dark:text-[#FBBF24]">
                <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Data Packages Currently Switched Off</p>
                  <p className="mt-0.5 opacity-90">{offlineNotice}</p>
                </div>
              </div>
            )}
            <PromoCodeBanner />
            <NumberFilteringBanner />
            {children}
          </div>

          {/* Global Bottom Footer */}
          <footer className="mt-10 border-t border-[#E2E8F0] dark:border-[#252B3B] pt-4 text-xs text-[#475569] dark:text-[#94A3B8] w-full max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <span>Toppify © {new Date().getFullYear()} · All Rights Reserved</span>
                <span>·</span>
                <Link href="/about" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  About Us
                </Link>
                <span>·</span>
                <Link href="/faq" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  FAQs
                </Link>
                <span>·</span>
                <Link href="/reviews" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  Reviews
                </Link>
                <span>·</span>
                <Link href="/terms" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  Terms
                </Link>
                <span>·</span>
                <Link href="/refund-policy" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  Refund &amp; Cancellation
                </Link>
                <span>·</span>
                <Link href="/privacy" target="_blank" className="hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors">
                  Privacy
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span>
                  Powered by <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Toppify</span>
                </span>
                <span>·</span>
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                  <span>Network Status: Operational</span>
                </div>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {/* ── MOBILE BOTTOM NAVIGATION BAR ──────────────────────────────────── */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#11141D]/95 backdrop-blur-xl border-t border-[#E2E8F0] dark:border-[#252B3B] px-1 pt-1.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex items-center justify-around">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center py-0.5 px-1 rounded-lg transition-colors min-w-[52px] text-center",
                isActive
                  ? "text-[#4F46E5] dark:text-[#6366F1]"
                  : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
              )}
            >
              <div
                className={cn(
                  "p-1 rounded-lg transition-colors",
                  isActive && "bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1]"
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <span
                className={cn(
                  "text-[10px] mt-0.5 tracking-tight leading-none truncate max-w-[62px]",
                  isActive ? "font-semibold text-[#4F46E5] dark:text-[#6366F1]" : "font-medium"
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Floating System Support Chat Bubble */}
      <SystemChatWidget user={user} />

      {/* Interactive Page-by-Page Walkthrough Tour */}
      <UserWalkthrough userName={user.name} />
    </div>
  );
}

export { BundlePortalShell as CommonTechShell };
export type { BundlePortalShellProps as CommonTechShellProps };
