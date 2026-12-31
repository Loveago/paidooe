"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Store, Package, Settings, Wallet, MessageSquare, Bell, Ban, Disc, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const SUBNAV_ITEMS = [
  { href: "/dashboard/storefront", label: "Overview", icon: Store, exact: true },
  { href: "/dashboard/storefront/products", label: "Pricing Engine", icon: Package },
  { href: "/dashboard/storefront/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/storefront/spin", label: "Spin & Win", icon: Disc },
  { href: "/dashboard/storefront/blacklist", label: "Blacklist", icon: Ban },
  { href: "/dashboard/storefront/settings", label: "Store Identity", icon: Settings },
  { href: "/dashboard/storefront/reviews", label: "Customer Reviews", icon: MessageSquare },
  { href: "/dashboard/storefront/wallet", label: "Settlement & Payouts", icon: Wallet },
];

export function StorefrontSubnav() {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const [adminSpinEnabled, setAdminSpinEnabled] = React.useState<boolean>(false);

  React.useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  React.useEffect(() => {
    let active = true;
    fetch("/api/storefront/spin-config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) {
          setAdminSpinEnabled(Boolean(json.adminSpinEnabled));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!pendingHref) return;
    const timer = setTimeout(() => setPendingHref(null), 8000);
    return () => clearTimeout(timer);
  }, [pendingHref]);

  const visibleItems = SUBNAV_ITEMS.filter(
    (item) => item.href !== "/dashboard/storefront/spin" || adminSpinEnabled
  );

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none rounded-2xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-1.5 text-xs font-bold shadow-xl backdrop-blur-xl">
      {visibleItems.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const isPending = pendingHref === item.href;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={(e) => {
              if (active) return;
              if (pendingHref) {
                e.preventDefault();
                return;
              }
              setPendingHref(item.href);
            }}
            className={cn(
              "flex items-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 transition-all whitespace-nowrap text-xs font-bold shrink-0",
              active
                ? "bg-indigo-600 text-white font-semibold shadow-sm"
                : isPending
                ? "bg-slate-100 dark:bg-[#1A1F2C] text-slate-900 dark:text-white opacity-90 animate-pulse border border-[#E2E8F0] dark:border-[#252B3B]"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A1F2C]"
            )}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Icon className={cn("h-4 w-4", active ? "text-white" : "text-indigo-600 dark:text-indigo-400")} />
            )}
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
