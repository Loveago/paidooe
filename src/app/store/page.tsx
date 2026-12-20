import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Search, ShieldCheck, Store, Zap, Radio } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = {
  title: "Storefront Directory | Toppify",
  description:
    "Look up a verified Toppify merchant storefront to purchase instant MTN, Telecel, and AirtelTigo data bundles.",
  icons: {
    icon: [
      { url: "/store/icon.svg", type: "image/svg+xml" },
      { url: "/store/favicon.ico", sizes: "any" },
      { url: "/store/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/store/apple-icon.svg", type: "image/svg+xml" },
      { url: "/store/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default async function StorefrontIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const params = await searchParams;
  const rawSlug = typeof params.slug === "string" ? params.slug.trim().toLowerCase() : "";
  const cleanSlug = rawSlug.replace(/[^a-z0-9-]/g, "");

  if (cleanSlug) {
    redirect(`/store/${cleanSlug}`);
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col justify-between px-4 py-8 sm:px-6 selection:bg-[#4F46E5] selection:text-white">
      {/* Top Bar */}
      <header className="mx-auto w-full max-w-2xl flex items-center justify-between pb-6 border-b border-[#E2E8F0] dark:border-[#252B3B]">
        <BrandLogo size="sm" href="/store" showTagline={true} />

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors"
          >
            Merchant Login
          </Link>
        </div>
      </header>

      {/* Main Directory Lookup Card */}
      <div className="mx-auto w-full max-w-2xl py-10 sm:py-14 space-y-8">
        <div className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-2.5 py-1 text-[11px] font-semibold text-[#4F46E5] dark:text-[#6366F1]">
            <Store className="h-3.5 w-3.5" />
            <span>Merchant Portal Lookup</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Find a Toppify Storefront
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-lg leading-relaxed">
            Enter a merchant&apos;s store handle below to browse non-expiry MTN, Telecel, and AirtelTigo data bundles or track an existing order.
          </p>
        </div>

        {/* Lookup Form */}
        <section className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-5 sm:p-6 space-y-4">
          <form method="GET" action="/store" className="space-y-3">
            <label
              htmlFor="store-slug-input"
              className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Storefront Handle / Slug
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex flex-1 items-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] focus-within:border-[#4F46E5] dark:focus-within:border-[#6366F1] transition-colors">
                <span className="pl-3 pr-1.5 text-xs font-mono text-[#475569] dark:text-[#94A3B8] select-none shrink-0">
                  /store/
                </span>
                <input
                  id="store-slug-input"
                  name="slug"
                  type="text"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="merchant-name"
                  className="w-full bg-transparent py-2.5 pr-3 text-sm font-mono text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/50 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer shrink-0"
              >
                <Search className="h-4 w-4" />
                <span>Visit Storefront</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              Use lowercase letters, numbers, and hyphens (for example: <span className="font-mono text-[#0F172A] dark:text-[#F8FAFC]">accra-data</span>).
            </p>
          </form>
        </section>

        {/* Platform Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-4 space-y-1.5">
            <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#4F46E5]/10 text-[#4F46E5] dark:bg-[#6366F1]/15 dark:text-[#6366F1]">
              <Zap className="h-4 w-4" />
            </div>
            <h2 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Automated Dispatch
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Direct SIM crediting across MTN, Telecel, and AirtelTigo networks.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-4 space-y-1.5">
            <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h2 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Verified Mobile Money
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Instant Paystack MoMo clearing with 256-bit encrypted checkout.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-4 space-y-1.5">
            <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D9488]/10 text-[#0D9488] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
              <Radio className="h-4 w-4" />
            </div>
            <h2 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Live Order Telemetry
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Track every bundle delivery in real time by phone or reference ID.
            </p>
          </div>
        </section>

        {/* Merchant CTA */}
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Want to launch your own data storefront?
            </p>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              Create a Toppify merchant account and start selling in minutes.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-3.5 py-2 text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:bg-[#F8FAFC] dark:hover:bg-[#11141D]/80 transition-colors shrink-0"
          >
            <span>Open a Storefront</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Footer */}
      <footer className="mx-auto w-full max-w-2xl pt-6 border-t border-[#E2E8F0] dark:border-[#252B3B] text-xs text-[#475569] dark:text-[#94A3B8]">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <span className="font-medium">
            Toppify Storefronts © {new Date().getFullYear()}
          </span>
          <div className="flex items-center gap-3">
            <Link href="/terms" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors">
              Terms
            </Link>
            <span>·</span>
            <Link href="/refund-policy" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors">
              Refunds
            </Link>
            <span>·</span>
            <Link href="/privacy" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors">
              Privacy
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
