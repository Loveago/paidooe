"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Clock,
  Menu as MenuIcon,
  X,
  Send,
  ShieldCheck,
  Signal,
  ArrowLeft,
  Megaphone,
  Sun,
  Moon,
  Gift,
} from "lucide-react";
import { NetworkLogo } from "./network-logo";
import { NETWORK_BRANDS, networkHref, storeHref } from "./brands";
import { buildWhatsAppLink } from "@/lib/storefront-utils";
import type { NetworkProvider } from "@/lib/types";

export interface StoreChromeProps {
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  whatsapp?: string | null;
  whatsappGroupLink?: string | null;
  email?: string | null;
  location?: string | null;
  contactText?: string | null;
  whatsappLabel?: string | null;
  notice?: string | null;
  networks: NetworkProvider[];
  freeClaimEnabled?: boolean;
  children: React.ReactNode;
}

function whatsappLink(number: string | null | undefined, text?: string): string | null {
  return buildWhatsAppLink(number, text);
}

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.074-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

function StoreMark({
  name,
  logoUrl,
  size = "h-9 w-9",
}: {
  name: string;
  logoUrl?: string | null;
  size?: string;
}) {
  return (
    <span
      className={`relative inline-flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#4F46E5] dark:bg-[#6366F1] text-white border border-[#E2E8F0] dark:border-[#252B3B]`}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span className="text-xs font-bold tracking-wider text-white">
          {name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </span>
  );
}

export function StoreChrome(props: StoreChromeProps) {
  const {
    name,
    slug,
    description,
    logoUrl,
    whatsapp,
    contactText,
    whatsappLabel,
    notice,
    networks,
    freeClaimEnabled = false,
    children,
  } = props;
  const pathname = usePathname();
  const isHome = pathname === `/${slug}` || pathname === `/store/${slug}`;

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [promoVisible, setPromoVisible] = React.useState(true);
  const [chatBoxOpen, setChatBoxOpen] = React.useState(false);
  const [chatMessage, setChatMessage] = React.useState("");
  const { resolvedTheme, setTheme } = useTheme();
  const [themeMounted, setThemeMounted] = React.useState(false);

  React.useEffect(() => {
    setThemeMounted(true);
  }, []);

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  // Listen for custom open-store-drawer event fired from the hero header button
  React.useEffect(() => {
    const handleOpen = () => setDrawerOpen(true);
    window.addEventListener("open-store-drawer", handleOpen);
    return () => window.removeEventListener("open-store-drawer", handleOpen);
  }, []);

  const wa = whatsappLink(whatsapp);
  const bannerText = notice?.trim() || "";
  const bannerCopies = bannerText.length > 100 ? 1 : 2;
  const bannerDurationSec = Math.max(
    22,
    Math.round((bannerText.length * bannerCopies + 45) * 0.18)
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] transition-colors pb-16 sm:pb-0 selection:bg-[#4F46E5] selection:text-white">
      {/* Top Announcement Bar (scrolling marquee matching main site) */}
      {promoVisible && bannerText && (
        <div
          className="banner-container relative z-40 overflow-hidden bg-[#4F46E5] dark:bg-[#11141D] text-white border-b border-[#4338CA]/40 dark:border-[#252B3B] select-none"
          role="region"
          aria-label="Store Announcement"
        >
          <div className="relative flex w-full items-center py-1.5 sm:py-2 px-3 overflow-hidden">
            {/* Left Notice Badge */}
            <div className="hidden sm:flex items-center gap-1.5 shrink-0 pr-3 border-r border-white/20 dark:border-[#252B3B] z-10 bg-[#4F46E5] dark:bg-[#11141D] pl-1">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#2DD4BF] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#14B8A6]" />
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#99F6E4] dark:text-[#14B8A6]">
                <Megaphone className="h-3 w-3" />
                <span>Notice</span>
              </span>
            </div>

            {/* Continuous sliding marquee text */}
            <div className="flex-1 overflow-hidden relative">
              <div
                className="animate-banner-slide py-0.5 text-xs sm:text-sm font-semibold tracking-wide text-white flex items-center"
                style={{ animationDuration: `${bannerDurationSec}s` }}
              >
                <span className="inline-flex items-center gap-3 px-6 text-indigo-50 dark:text-slate-200">
                  <span className="text-[#99F6E4] dark:text-[#14B8A6]">⚡</span>
                  <span>{bannerText}</span>
                  {bannerCopies > 1 && (
                    <>
                      <span className="text-white/40 font-bold">·</span>
                      <span className="text-[#99F6E4] dark:text-[#14B8A6]">📢</span>
                      <span>{bannerText}</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <button
              type="button"
              aria-label="Dismiss banner"
              onClick={() => setPromoVisible(false)}
              className="ml-2 rounded-md p-1 text-white/75 hover:text-white transition-colors cursor-pointer shrink-0 z-10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Sub-page Header: Clean hairline merchant header on subpages (e.g. /track, /order/ref) */}
      {!isHome && (
        <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#11141D]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#252B3B] px-4 py-3">
          <div className="mx-auto flex max-w-xl items-center justify-between">
            <Link
              href={storeHref(slug)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Store</span>
            </Link>

            <span className="font-display font-bold text-sm tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[180px]">
              {name}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                title={themeMounted && resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                className="p-1.5 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] rounded-lg transition-colors cursor-pointer"
              >
                {themeMounted && resolvedTheme === "dark" ? (
                  <Sun className="h-4.5 w-4.5 text-amber-400" />
                ) : (
                  <Moon className="h-4.5 w-4.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="p-1.5 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] rounded-lg transition-colors cursor-pointer"
                title="Open Menu"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Page Canvas */}
      {isHome && (
        <div className="fixed top-3 right-3 z-40 sm:top-4 sm:right-4">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            title={themeMounted && resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#475569] shadow-md backdrop-blur transition hover:scale-105 hover:text-[#0F172A] dark:border-[#252B3B] dark:bg-[#11141D]/95 dark:text-[#94A3B8] dark:hover:text-white cursor-pointer"
          >
            {themeMounted && resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      )}
      <main className="relative z-10">{children}</main>

      {/* ── CLEAN MERCHANT FOOTER ──────────────────────────────────────────── */}
      <footer className="mt-16 px-4 pb-12 border-t border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D]">
        <div className="mx-auto max-w-xl py-8 space-y-6 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <StoreMark name={name} logoUrl={logoUrl} size="h-10 w-10" />
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">{name}</h3>
                <span className="text-xs text-[#4F46E5] dark:text-[#6366F1] font-semibold flex items-center gap-1 justify-center sm:justify-start">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
                  Verified Merchant
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488]/10 dark:bg-[#14B8A6]/15 text-[#0D9488] dark:text-[#14B8A6] border border-[#0D9488]/20 dark:border-[#14B8A6]/25 px-3 py-1.5 text-xs font-semibold hover:bg-[#0D9488]/15 transition-colors"
                >
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  <span>WhatsApp Help</span>
                </a>
              )}
            </div>
          </div>

          {description && (
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              {description}
            </p>
          )}

          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#252B3B] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <p>
                {name} © {new Date().getFullYear()} · All Rights Reserved
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href={`/terms?from=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}`}
                className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
              >
                Terms
              </Link>
              <span>·</span>
              <Link
                href={`/refund-policy?from=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}`}
                className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
              >
                Refunds
              </Link>
              <span>·</span>
              <Link
                href={`/privacy?from=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}`}
                className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
              >
                Privacy
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* ── CONCIERGE CHAT WIDGET ────────────────────────────────────────────── */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {chatBoxOpen && (
          <div
            role="dialog"
            aria-label="Chat with Admin"
            className="w-80 sm:w-96 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-4 shadow-xl transition-all duration-200 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#252B3B] pb-3">
              <div className="flex items-center gap-2.5">
                <StoreMark name={name} logoUrl={logoUrl} size="h-8 w-8" />
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Direct Store Assistance
                  </h3>
                  <p className="flex items-center gap-1.5 text-[10px] text-[#0D9488] dark:text-[#14B8A6] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                    Online for {name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close chat box"
                onClick={() => setChatBoxOpen(false)}
                className="rounded-lg p-1 text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = chatMessage.trim();
                const target = trimmed ? whatsappLink(whatsapp, trimmed) : wa;
                if (target) {
                  window.open(target, "_blank", "noopener,noreferrer");
                  setChatBoxOpen(false);
                  setChatMessage("");
                }
              }}
              className="mt-3 space-y-3"
            >
              <textarea
                rows={3}
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Type your message or order reference..."
                autoFocus
                className="w-full resize-none rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none transition-colors"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  Opens WhatsApp
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white dark:text-[#090B10] transition-colors cursor-pointer"
                >
                  <Send className="h-3 w-3" />
                  <span>Send Message</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {wa && (
          <div className="flex items-center gap-2">
            {!chatBoxOpen && (contactText || whatsappLabel) && (
              <button
                type="button"
                onClick={() => setChatBoxOpen(true)}
                className="hidden sm:inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF]/95 dark:bg-[#11141D]/95 px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] shadow-sm backdrop-blur-xs hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors cursor-pointer"
              >
                {whatsappLabel || contactText}
              </button>
            )}
            <button
              type="button"
              aria-label="Chat on WhatsApp"
              onClick={() => setChatBoxOpen((v) => !v)}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-md transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              {chatBoxOpen ? <X className="h-5 w-5" /> : <WhatsAppIcon className="h-6 w-6" />}
            </button>
          </div>
        )}
      </div>

      {/* ── SLIDE-OUT MENU DRAWER ─────────────────────────────────────────────── */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs cursor-default transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute right-0 top-0 flex h-full w-[85%] max-w-sm flex-col overflow-y-auto bg-[#FFFFFF] dark:bg-[#11141D] border-l border-[#E2E8F0] dark:border-[#252B3B] shadow-xl animate-in slide-in-from-right duration-250">
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-[#252B3B]">
              <div className="flex items-center gap-3">
                <StoreMark name={name} logoUrl={logoUrl} size="h-9 w-9" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{name}</h2>
                  <span className="flex items-center gap-1 text-[10px] text-[#475569] dark:text-[#94A3B8] font-medium">
                    Verified Telecom Merchant
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="p-4 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-1">
                Navigation
              </span>

              <Link
                href={storeHref(slug)}
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 p-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
              >
                <div className="h-8 w-8 rounded-lg bg-[#4F46E5]/10 text-[#4F46E5] dark:bg-[#6366F1]/15 dark:text-[#6366F1] flex items-center justify-center">
                  <Signal className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Buy Data Packages</div>
                  <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Browse all carrier plans</div>
                </div>
              </Link>

              <Link
                href={storeHref(slug, "track")}
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 p-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
              >
                <div className="h-8 w-8 rounded-lg bg-[#0D9488]/10 text-[#0D9488] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6] flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Track Order Status</div>
                  <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Live delivery telemetry</div>
                </div>
              </Link>

              {freeClaimEnabled && (
                <Link
                  href={storeHref(slug, "claim")}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-emerald-300/70 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:border-emerald-500 transition-colors"
                >
                  <div className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">Free Claim</div>
                    <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">Redeem Spin &amp; Win code</div>
                  </div>
                </Link>
              )}
            </div>

            {/* Carrier Networks List */}
            <div className="px-4 py-2 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] px-1">
                Carrier Networks
              </span>

              <div className="space-y-1.5">
                {networks.map((n) => {
                  const brand = NETWORK_BRANDS[n];
                  return (
                    <Link
                      key={n}
                      href={networkHref(slug, n)}
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`h-8 w-8 rounded-lg flex items-center justify-center p-1.5 ${brand.tile}`}>
                          <NetworkLogo network={n} className="h-full w-full object-contain" />
                        </div>
                        <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {brand.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#4F46E5] dark:text-[#6366F1]">
                        View →
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Drawer Bottom Contact */}
            <div className="mt-auto p-4 border-t border-[#E2E8F0] dark:border-[#252B3B] space-y-2">
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#0D9488] hover:bg-[#0F766E] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] py-2.5 text-xs font-semibold text-white dark:text-[#090B10] transition-colors"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
