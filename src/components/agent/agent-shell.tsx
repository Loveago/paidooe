"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  SendHorizontal,
  ShoppingCart,
  Package,
  AlertCircle,
  Wallet,
  Users,
  Store,
  ShieldCheck,
  UserCircle,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Sparkles,
  ChevronRight,
  Gift,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatGHS, type AuthUser } from "@/lib/types";
import { useToast } from "@/components/toast";
import { NotificationCenter } from "@/components/notifications/notification-center";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchExact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/agent", icon: LayoutDashboard, matchExact: true },
  { label: "Buy Now", href: "/dashboard/buy-now", icon: ShoppingCart },
  { label: "Bulk Buy", href: "/dashboard/send", icon: SendHorizontal },
  { label: "Spin & Win", href: "/dashboard/spin", icon: Gift },
  { label: "Orders", href: "/dashboard/orders", icon: Package },
  { label: "Reports", href: "/dashboard/not-received", icon: AlertCircle },
  { label: "Wallet & Billing", href: "/dashboard/billing", icon: Wallet },
  { label: "Affiliate Network", href: "/dashboard/affiliate", icon: Users },
  { label: "My Storefront", href: "/dashboard/storefront", icon: Store },
  { label: "MTN Verification", href: "/dashboard/mtn-verification", icon: ShieldCheck },
  { label: "Profile", href: "/dashboard/profile", icon: UserCircle },
];

export function AgentShell({
  user: initialUser,
  children,
}: {
  user: AuthUser | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  // Close drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  // Public auth & recruitment routes (including subdomain-rewritten /:code URLs
  // on agent.topiphy.com) render cleanly without the shell; /agent and /dashboard/* stay inside AgentShell.
  const isAuthOrRecruitmentRoute =
    !user ||
    pathname === "/agent/login" ||
    pathname === "/agent/register" ||
    (pathname !== "/agent" && !pathname.startsWith("/dashboard"));

  if (isAuthOrRecruitmentRoute) {
    return <>{children}</>;
  }

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setDrawerOpen(false);
      toast("Signed out of Sub-Agent Hub", "info");
      window.location.assign("/agent/login?logged_out=1");
    } catch {
      toast("Failed to sign out. Please try again.", "error");
      setSigningOut(false);
    }
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const isNavActive = (item: NavItem) => {
    if (item.matchExact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F4FBF8] text-slate-900 dark:bg-[#07110E] dark:text-slate-100 flex flex-col">
      {/* Top Emerald/Slate Brand Header */}
      <header className="sticky top-0 z-40 border-b border-emerald-200/70 bg-white/90 backdrop-blur-md dark:border-emerald-900/50 dark:bg-[#0B1714]/90">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4">
            {/* Left: Mobile Menu + Partner Brand */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>

              <Link href="/agent" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
                <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-sm shadow-emerald-600/25 group-hover:scale-[1.03] transition-transform">
                  <Sparkles className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                </div>
                <div className="leading-tight min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white">
                      Partner Portal
                    </span>
                    <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                      Hub
                    </span>
                  </div>
                  <p className="truncate text-[10px] sm:text-[11px] font-medium text-emerald-700/85 dark:text-emerald-400/85">
                    Sub-Agent Hub
                  </p>
                </div>
              </Link>
            </div>

            {/* Right: Balance + User Badge + Theme Toggle + Sign Out */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {user && (
                <Link
                  href="/dashboard/billing"
                  className="hidden sm:inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-900/70 transition-colors"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#059669] dark:text-[#10B981]" />
                  <span className="font-mono tabular-nums">{formatGHS(user.balance)}</span>
                </Link>
              )}

              {user && (
                <div className="hidden md:flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-emerald-900/60 dark:bg-[#10201B]">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#059669] text-[11px] font-bold text-white uppercase">
                    {(user.name || user.username || "A").slice(0, 1)}
                  </span>
                  <div className="flex items-center gap-1.5 pr-1">
                    <span className="max-w-[120px] truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {user.name || user.username}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                      Sub-Agent
                    </span>
                  </div>
                </div>
              )}

              {user && <NotificationCenter user={user} admin={false} />}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-emerald-900/70 dark:bg-[#10201B] dark:text-slate-300 dark:hover:border-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
              >
                {mounted ? (
                  resolvedTheme === "dark" ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )
                ) : (
                  <Sun className="h-4 w-4 opacity-50" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                aria-label="Sign out"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-emerald-900/70 dark:bg-[#10201B] dark:text-slate-200 dark:hover:border-red-500/40 dark:hover:bg-red-500/10 dark:hover:text-red-300 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{signingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>

          {/* Sleek Partner Pill Navigation Bar (Desktop) */}
          <nav
            aria-label="Sub-Agent Hub navigation"
            className="hidden lg:flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3 pt-0.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                    active
                      ? "bg-[#059669] text-white shadow-sm shadow-emerald-600/25 dark:bg-[#10B981] dark:text-[#042319]"
                      : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 dark:text-slate-300 dark:hover:bg-emerald-950/80 dark:hover:text-emerald-300"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl border-r border-emerald-200/70 dark:bg-[#0B1714] dark:border-emerald-900/60">
            <div className="flex h-16 items-center justify-between px-4 border-b border-emerald-100 dark:border-emerald-900/50">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#059669] to-[#0D9488] text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Partner Portal
                  </p>
                  <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                    Sub-Agent Hub
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-emerald-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user && (
              <div className="mx-3 mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {user.name || user.username}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-300">
                    Sub-Agent
                  </span>
                </div>
                <Link
                  href="/dashboard/billing"
                  onClick={() => setDrawerOpen(false)}
                  className="mt-2.5 flex items-center justify-between border-t border-emerald-200/60 pt-2 transition hover:opacity-80 dark:border-emerald-800/50 cursor-pointer"
                >
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Wallet Balance
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
                    {formatGHS(user.balance)}
                  </span>
                </Link>
              </div>
            )}

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#059669] text-white shadow-sm dark:bg-[#10B981] dark:text-[#042319]"
                        : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 dark:text-slate-200 dark:hover:bg-emerald-950/70 dark:hover:text-emerald-300"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    <ChevronRight
                      className={cn(
                        "h-3.5 w-3.5",
                        active ? "opacity-80" : "opacity-30"
                      )}
                    />
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-emerald-100 p-3 dark:border-emerald-900/50">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-emerald-900/70 dark:bg-[#10201B] dark:text-slate-200 dark:hover:border-red-500/40 dark:hover:bg-red-500/10 dark:hover:text-red-300 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-8 sm:px-6 sm:py-6 lg:px-8">
        {children}
      </main>

      {/* Subtle Partner Footer */}
      <footer className="border-t border-emerald-200/60 bg-white/60 py-4 dark:border-emerald-900/40 dark:bg-[#0B1714]/60">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 lg:px-8 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Partner Portal
            </span>
            <span>·</span>
            <span>Sub-Agent Hub</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-emerald-700 dark:hover:text-emerald-400">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-emerald-700 dark:hover:text-emerald-400">
              Privacy
            </Link>
            <Link href="/refund-policy" className="hover:text-emerald-700 dark:hover:text-emerald-400">
              Refund Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
