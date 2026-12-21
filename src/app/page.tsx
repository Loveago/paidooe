import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { BrandLogo } from "@/components/brand-logo";
import {
  Activity,
  ArrowRight,
  Lock,
  ShieldCheck,
  Store,
  Zap,
} from "lucide-react";

export const dynamic = "force-dynamic";

const CARRIER_HIGHLIGHTS = [
  {
    name: "MTN Ghana",
    code: "MTN",
    status: "Operational",
    uptime: "99.9%",
    note: "Non-expiry data bundles & direct switch",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  {
    name: "Telecel",
    code: "TLC",
    status: "Operational",
    uptime: "99.8%",
    note: "High-throughput reseller fulfillment",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  },
  {
    name: "AT Ghana",
    code: "AT",
    status: "Operational",
    uptime: "99.7%",
    note: "AirtelTigo iShare & BigTime routing",
    dotClass: "bg-[#4F46E5] dark:bg-[#6366F1]",
    badgeClass:
      "bg-[#4F46E5]/10 text-[#4F46E5] dark:text-[#818CF8] border-[#4F46E5]/20",
  },
];

export default async function HomePage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] selection:bg-[#4F46E5] selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF]/90 dark:bg-[#11141D]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 h-16">
          <BrandLogo size="md" href="/" showTagline={true} />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/store"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-3.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] transition-colors"
            >
              <Store className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
              <span>Storefront Directory</span>
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center rounded-lg px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
            >
              <span>Create Account</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero & Carrier Gateway */}
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[#E2E8F0] dark:border-[#252B3B]">
          {/* Subtle Indigo / Teal Ambient Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[380px] w-[720px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(79,70,229,0.14),rgba(13,148,136,0.06),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.2),rgba(20,184,166,0.08),transparent_70%)] blur-2xl"
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 lg:py-24">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              {/* Left Hero Copy & CTAs */}
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4F46E5] dark:text-[#818CF8]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                  Telecom &amp; Reseller Infrastructure
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-[1.1]">
                  Precision data dispatch for modern resellers.
                </h1>

                <p className="max-w-xl text-sm sm:text-base text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Route non-expiry data bundles directly across Ghana&apos;s major carriers with automated MoMo reconciliation, sub-account controls, and branded storefronts.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/register"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-5 text-sm font-semibold text-white shadow-xs transition-colors"
                  >
                    <span>Create Account</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] px-5 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] transition-colors"
                  >
                    <span>Sign In</span>
                  </Link>
                  <Link
                    href="/store"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#0D9488]/30 dark:border-[#14B8A6]/30 bg-[#0D9488]/8 dark:bg-[#14B8A6]/10 hover:bg-[#0D9488]/15 dark:hover:bg-[#14B8A6]/20 px-5 text-sm font-semibold text-[#0D9488] dark:text-[#14B8A6] transition-colors"
                  >
                    <Store className="h-4 w-4" />
                    <span>Storefront Directory</span>
                  </Link>
                </div>

                {/* Key Capabilities */}
                <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[#E2E8F0] dark:border-[#252B3B]">
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8]">
                      <Zap className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Automated Fulfillment
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
                        Instant USSD &amp; API switch routing.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D9488]/10 dark:bg-[#14B8A6]/15 text-[#0D9488] dark:text-[#14B8A6]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Verified Settlements
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
                        Paystack &amp; MoMo wallet ledgering.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Carrier Dispatch Health Panel */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#252B3B] pb-4">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[#4F46E5] dark:text-[#6366F1]" />
                      <span className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Carrier Dispatch Health
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488]/10 dark:bg-[#14B8A6]/15 border border-[#0D9488]/25 dark:border-[#14B8A6]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#0D9488] dark:text-[#14B8A6]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                      All Systems Nominal
                    </span>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B]">
                    {CARRIER_HIGHLIGHTS.map((carrier) => (
                      <div
                        key={carrier.code}
                        className="flex items-center justify-between py-3.5 first:pt-4 last:pb-1"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`h-2 w-2 rounded-full ${carrier.dotClass}`}
                            />
                            <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {carrier.name}
                            </span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${carrier.badgeClass}`}
                            >
                              {carrier.code}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] pl-4.5">
                            {carrier.note}
                          </p>
                        </div>

                        <div className="text-right shrink-0 pl-3">
                          <p className="font-mono tabular-nums text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            {carrier.uptime}
                          </p>
                          <p className="text-[11px] text-[#0D9488] dark:text-[#14B8A6] font-medium">
                            {carrier.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#E2E8F0] dark:border-[#252B3B] flex items-center justify-between text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    <span>Toppify Reseller Platform</span>
                    <span className="font-mono tabular-nums">GHS · Direct Switch</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#475569] dark:text-[#94A3B8]">
          <span className="text-[#475569] dark:text-[#94A3B8]">
            Powered by{" "}
            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Toppify
            </span>
          </span>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/about"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              About Us
            </Link>
            <Link
              href="/faq"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              FAQs
            </Link>
            <Link
              href="/reviews"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Reviews
            </Link>
            <Link
              href="/terms"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Terms
            </Link>
            <Link
              href="/refund-policy"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Refund &amp; Cancellation
            </Link>
            <Link
              href="/privacy"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Privacy
            </Link>
            <Link
              href="/store"
              className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors"
            >
              Storefront Directory
            </Link>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#14B8A6]" />
              Paystack Secured
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
