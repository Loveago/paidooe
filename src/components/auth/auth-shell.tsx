import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { AuthThemeToggle } from "@/components/auth/auth-theme-toggle";
import { ShieldCheck, Activity, Zap, Lock } from "lucide-react";

const CARRIER_HEALTH = [
  {
    name: "MTN Ghana",
    code: "MTN",
    status: "Operational",
    uptime: "99.9%",
    accentClass: "bg-amber-500",
  },
  {
    name: "Telecel",
    code: "TLC",
    status: "Operational",
    uptime: "99.8%",
    accentClass: "bg-rose-500",
  },
  {
    name: "AT Ghana",
    code: "AT",
    status: "Operational",
    uptime: "99.7%",
    accentClass: "bg-[#6366F1]",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col selection:bg-[#4F46E5] selection:text-white">
      {/* Main Split: Form Card Left, Obsidian/Indigo Showcase Right */}
      <div className="flex-1 grid lg:grid-cols-2">
        {/* Left Panel: Toppify Brand + Centered Auth Form Card */}
        <div className="flex flex-col justify-between p-5 sm:p-8 lg:p-12">
          {/* Top Brand Header */}
          <div className="flex items-center justify-between gap-2">
            <BrandLogo size="sm" href="/store" showTagline={true} />
            <div className="flex items-center gap-2 shrink-0">
              <AuthThemeToggle />
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] px-2.5 py-1 text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
                Gateway Online
              </span>
            </div>
          </div>

          {/* Centered Form Card */}
          <div className="my-auto mx-auto w-full max-w-[420px] py-8">
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-6 sm:p-8 shadow-xs">
              <div className="mb-6">
                <h2 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {subtitle}
                  </p>
                )}
              </div>

              {children}
            </div>
          </div>

          {/* Footer Bar */}
          <footer className="pt-4 border-t border-[#E2E8F0] dark:border-[#252B3B] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[#475569] dark:text-[#94A3B8]">
              Powered by{" "}
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Toppify
              </span>
            </span>
            <div className="flex flex-wrap items-center justify-center gap-3">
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
          </footer>
        </div>

        {/* Right Panel: Obsidian/Indigo Showcase Panel */}
        <div className="relative hidden lg:flex flex-col justify-between border-l border-[#252B3B] bg-[#090B10] text-[#F8FAFC] p-10 xl:p-14 overflow-hidden">
          {/* Subtle Indigo-Teal Radial Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(circle at 80% 18%, rgba(99, 102, 241, 0.24), transparent 48%), radial-gradient(circle at 18% 82%, rgba(20, 184, 166, 0.16), transparent 46%)",
            }}
          />

          {/* Top Brand & Security Badge */}
          <div className="relative z-10 flex items-center justify-between">
            <BrandLogo size="md" href="/store" showTagline={true} variant="dark" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#252B3B] bg-[#11141D] px-3 py-1 text-[11px] font-medium text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#14B8A6]" />
              TLS 1.3 · Paystack Verified
            </span>
          </div>

          {/* Center Value Proposition & Carrier Health Card */}
          <div className="relative z-10 my-auto max-w-lg space-y-8 py-8">
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#818CF8]">
                Telecom &amp; Reseller Infrastructure
              </p>
              <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-tight text-[#F8FAFC] leading-[1.15]">
                Precision data dispatch for modern resellers.
              </h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Route non-expiry data bundles directly across Ghana&apos;s major carriers with automated MoMo reconciliation, sub-account controls, and branded storefronts.
              </p>
            </div>

            {/* Carrier Dispatch Health Card */}
            <div className="rounded-xl border border-[#252B3B] bg-[#11141D]/90 p-5 shadow-lg">
              <div className="flex items-center justify-between border-b border-[#252B3B] pb-3.5">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#6366F1]" />
                  <span className="font-display text-xs font-semibold text-[#F8FAFC]">
                    Carrier Dispatch Health
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#14B8A6]/10 border border-[#14B8A6]/25 px-2 py-0.5 text-[11px] font-medium text-[#14B8A6]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#14B8A6]" />
                  All Systems Nominal
                </span>
              </div>

              <div className="divide-y divide-[#252B3B]">
                {CARRIER_HEALTH.map((carrier) => (
                  <div
                    key={carrier.code}
                    className="flex items-center justify-between py-3 first:pt-3.5 last:pb-0.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className={`h-2 w-2 rounded-full ${carrier.accentClass}`} />
                      <span className="text-xs font-medium text-[#F8FAFC]">
                        {carrier.name}
                      </span>
                      <span className="rounded-md bg-[#1A1F2C] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#94A3B8]">
                        {carrier.code}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-[#94A3B8]">
                        {carrier.status}
                      </span>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC]">
                        {carrier.uptime}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Security & Reliability Badges */}
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-[#252B3B] bg-[#11141D]/70 p-3.5 flex items-start gap-2.5">
                <Zap className="h-4 w-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    Automated Fulfillment
                  </p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    Instant USSD &amp; API switch routing.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-[#252B3B] bg-[#11141D]/70 p-3.5 flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#6366F1] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    Verified Settlements
                  </p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    Paystack &amp; MoMo wallet ledgering.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel Bottom Note */}
          <div className="relative z-10 flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Toppify Reseller Platform</span>
            <span className="font-mono tabular-nums">GHS · Direct Switch</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthFooterLink({
  href,
  prompt,
  cta,
}: {
  href: string;
  prompt: string;
  cta: string;
}) {
  return (
    <p className="mt-6 border-t border-[#E2E8F0] dark:border-[#252B3B] pt-4 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
      {prompt}{" "}
      <Link
        href={href}
        className="font-semibold text-[#4F46E5] hover:text-[#4338CA] dark:text-[#6366F1] dark:hover:text-[#818CF8] underline-offset-4 hover:underline transition-colors"
      >
        {cta}
      </Link>
    </p>
  );
}
