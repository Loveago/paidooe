"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import {
  FileText,
  ShieldCheck,
  RotateCcw,
  Printer,
  ChevronRight,
  Mail,
  Phone,
  Clock,
  ArrowRight,
  ArrowLeft,
  Store,
  Info,
  HelpCircle,
  Star,
} from "lucide-react";

interface LegalPageShellProps {
  currentSlug: "about" | "faq" | "reviews" | "terms" | "refund-policy" | "privacy";
  title: string;
  badge: string;
  lastUpdated: string;
  description: string;
  children: React.ReactNode;
}

const LEGAL_TABS = [
  {
    slug: "about" as const,
    href: "/about",
    label: "About Us",
    icon: Info,
  },
  {
    slug: "faq" as const,
    href: "/faq",
    label: "FAQs",
    icon: HelpCircle,
  },
  {
    slug: "reviews" as const,
    href: "/reviews",
    label: "Reviews",
    icon: Star,
  },
  {
    slug: "terms" as const,
    href: "/terms",
    label: "Terms of Service",
    icon: FileText,
  },
  {
    slug: "refund-policy" as const,
    href: "/refund-policy",
    label: "Refund & Cancellation",
    icon: RotateCcw,
  },
  {
    slug: "privacy" as const,
    href: "/privacy",
    label: "Privacy Policy",
    icon: ShieldCheck,
  },
];

function OriginStorefrontHeader() {
  const searchParams = useSearchParams();
  const fromSlug = searchParams?.get("from");
  const storeName = searchParams?.get("name");

  if (!fromSlug) {
    return (
      <Link
        href="/store"
        className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:hover:bg-[#1A1F2C] transition-colors"
      >
        Storefront Directory
      </Link>
    );
  }

  const returnUrl = `/${fromSlug}`;

  return (
    <Link
      href={returnUrl}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#4F46E5]/30 bg-[#4F46E5]/10 px-3.5 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-[#4F46E5]/15 dark:text-[#6366F1] dark:border-[#6366F1]/30 dark:bg-[#6366F1]/10 transition-colors"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>Back to {storeName || fromSlug}</span>
    </Link>
  );
}

function OriginStorefrontBanner() {
  const searchParams = useSearchParams();
  const fromSlug = searchParams?.get("from");
  const storeName = searchParams?.get("name");

  if (!fromSlug) return null;
  const returnUrl = `/${fromSlug}`;

  return (
    <div className="border-b border-[#4F46E5]/20 bg-[#4F46E5]/5 px-4 py-2.5 text-xs text-[#0F172A] dark:border-[#6366F1]/20 dark:bg-[#6366F1]/10 dark:text-[#F8FAFC]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-[#4F46E5] dark:text-[#6366F1] shrink-0" />
          <span>
            Viewing customer terms &amp; conditions for <strong>{storeName || fromSlug}</strong> storefront.
          </span>
        </div>
        <Link
          href={returnUrl}
          className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline dark:text-[#6366F1] shrink-0"
        >
          <span>Return to Storefront</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function OriginStorefrontTabs({ currentSlug }: { currentSlug: "about" | "faq" | "reviews" | "terms" | "refund-policy" | "privacy" }) {
  const searchParams = useSearchParams();
  const fromSlug = searchParams?.get("from");
  const storeName = searchParams?.get("name");

  const querySuffix = fromSlug
    ? `?from=${encodeURIComponent(fromSlug)}${storeName ? `&name=${encodeURIComponent(storeName)}` : ""}`
    : "";

  return (
    <div className="border-t border-[#E2E8F0] bg-[#F1F5F9]/70 dark:border-[#252B3B] dark:bg-[#090B10]/70">
      <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8 no-scrollbar">
        {LEGAL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentSlug === tab.slug;
          return (
            <Link
              key={tab.slug}
              href={`${tab.href}${querySuffix}`}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-[#4F46E5]/10 text-[#4F46E5] ring-1 ring-[#4F46E5]/25 dark:bg-[#6366F1]/15 dark:text-[#6366F1] dark:ring-[#6366F1]/30"
                  : "text-[#475569] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function OriginStorefrontCtaCard() {
  const searchParams = useSearchParams();
  const fromSlug = searchParams?.get("from");
  const storeName = searchParams?.get("name");

  if (!fromSlug) return null;
  const returnUrl = `/${fromSlug}`;

  return (
    <div className="mt-8 rounded-xl border border-[#4F46E5]/25 bg-[#FFFFFF] p-6 sm:p-8 text-center space-y-3 dark:border-[#6366F1]/25 dark:bg-[#11141D]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#4F46E5]/10 text-[#4F46E5] dark:bg-[#6366F1]/15 dark:text-[#6366F1] border border-[#4F46E5]/20 dark:border-[#6366F1]/25">
        <Store className="h-6 w-6" />
      </div>
      <div>
        <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          Ready to purchase from {storeName || fromSlug}?
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] max-w-md mx-auto">
          Return to the storefront anytime to pick your data package and complete your instant Mobile Money checkout.
        </p>
      </div>
      <div className="pt-2 flex justify-center">
        <Link
          href={returnUrl}
          className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to {storeName || fromSlug} Storefront</span>
        </Link>
      </div>
    </div>
  );
}

export function LegalPageShell({
  currentSlug,
  title,
  badge,
  lastUpdated,
  description,
  children,
}: LegalPageShellProps) {
  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#090B10] dark:text-[#F8FAFC] flex flex-col justify-between selection:bg-[#4F46E5] selection:text-white">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-md dark:border-[#252B3B] dark:bg-[#11141D]/95 print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/store"
              className="flex items-center gap-2 group transition-transform hover:scale-[1.01] active:scale-[0.99]"
            >
              <BrandLogo size="sm" showTagline={true} />
            </Link>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Legal &amp; Compliance
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={handlePrint}
              type="button"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:hover:bg-[#1A1F2C] transition-colors"
              title="Print document"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <Suspense fallback={null}>
              <OriginStorefrontHeader />
            </Suspense>
            <Link
              href="/login"
              className="rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#E2E8F0] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#F8FAFC] dark:hover:bg-[#252B3B] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="hidden sm:inline-flex rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] transition-colors"
            >
              Register
            </Link>
          </div>
        </div>

        {/* Policy Tab Switcher */}
        <Suspense fallback={null}>
          <OriginStorefrontTabs currentSlug={currentSlug} />
        </Suspense>
      </header>

      {/* Origin Storefront Banner if navigated from a storefront */}
      <Suspense fallback={null}>
        <OriginStorefrontBanner />
      </Suspense>

      {/* Hero Header */}
      <div className="relative z-10 border-b border-[#E2E8F0] bg-[#FFFFFF] px-4 py-10 sm:px-6 lg:px-8 dark:border-[#252B3B] dark:bg-[#11141D]">
        <div className="mx-auto max-w-4xl text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#4F46E5]/25 bg-[#4F46E5]/10 px-2.5 py-1 text-xs font-semibold text-[#4F46E5] dark:border-[#6366F1]/30 dark:bg-[#6366F1]/15 dark:text-[#6366F1]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {badge}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-1 text-xs font-medium text-[#475569] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#94A3B8]">
              <Clock className="h-3 w-3 text-[#0D9488] dark:text-[#14B8A6]" />
              {lastUpdated}
            </span>
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl dark:text-[#F8FAFC]">
            {title}
          </h1>

          <p className="mt-3 text-sm sm:text-base text-[#475569] leading-relaxed max-w-3xl dark:text-[#94A3B8]">
            {description}
          </p>
        </div>
      </div>

      {/* Document Content */}
      <main className="relative z-10 mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 sm:p-10 dark:border-[#252B3B] dark:bg-[#11141D]">
          {children}
        </div>

        {/* Quick Contact & Escalation Box */}
        <div className="mt-8 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 sm:p-8 dark:border-[#252B3B] dark:bg-[#11141D]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
                <span>Need Assistance or Legal Clarification?</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]">
                Our support team is active daily from 5:00 AM to 11:59 PM GMT (Monday – Sunday).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="mailto:alsweleinstein@gmail.com"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] transition-colors"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>alsweleinstein@gmail.com</span>
              </a>
              <a
                href="https://wa.me/233575097872"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#E2E8F0] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#F8FAFC] dark:hover:bg-[#252B3B] transition-colors"
              >
                <Phone className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
                <span className="font-mono">0575097872</span>
              </a>
            </div>
          </div>
        </div>

        {/* Return to Origin Storefront CTA Card */}
        <Suspense fallback={null}>
          <OriginStorefrontCtaCard />
        </Suspense>
      </main>

      {/* Global Footer */}
      <footer className="relative z-10 border-t border-[#E2E8F0] bg-[#FFFFFF] px-4 py-8 sm:px-6 lg:px-8 text-xs text-[#475569] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#94A3B8] print:hidden">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Toppify © 2026
            </span>
            <span>·</span>
            <span>
              Powered by <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Toppify</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs">
            <Link
              href="/terms"
              className={`hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors ${
                currentSlug === "terms" ? "font-semibold text-[#4F46E5] dark:text-[#6366F1]" : ""
              }`}
            >
              Terms of Service
            </Link>
            <span>·</span>
            <Link
              href="/refund-policy"
              className={`hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors ${
                currentSlug === "refund-policy" ? "font-semibold text-[#4F46E5] dark:text-[#6366F1]" : ""
              }`}
            >
              Refund Policy
            </Link>
            <span>·</span>
            <Link
              href="/privacy"
              className={`hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors ${
                currentSlug === "privacy" ? "font-semibold text-[#4F46E5] dark:text-[#6366F1]" : ""
              }`}
            >
              Privacy Policy
            </Link>
            <span>·</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#0D9488] dark:text-[#14B8A6]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Paystack PCI-DSS Secured
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
