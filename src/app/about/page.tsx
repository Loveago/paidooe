import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/legal-page-shell";
import {
  Zap,
  Layers,
  Store,
  Share2,
  ShieldCheck,
  Code2,
  Wallet,
  Phone,
  Mail,
  Clock,
  MapPin,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export const metadata: Metadata = {
  title: "About Us — Toppify",
  description:
    "Learn about Toppify — Ghana's digital telecom distribution, bulk data dispatch, reseller storefront, affiliate, and API services platform.",
};

const SERVICES = [
  {
    icon: Zap,
    title: "Mobile Data Bundle Distribution",
    desc: "Fast, automated delivery of non-expiry and promotional data packages across MTN Ghana, Telecel (formerly Vodafone), AirtelTigo iShare, and AT Big Time.",
  },
  {
    icon: Layers,
    title: "Bulk Order & Enterprise Dispatch",
    desc: "Upload Excel sheets or paste large recipient lists to process hundreds of data orders simultaneously for businesses, schools, and community resellers.",
  },
  {
    icon: Store,
    title: "Branded Reseller Storefronts",
    desc: "Merchants can launch their own custom-priced online data storefronts under topiphy.com, accept Paystack Mobile Money payments, and track payouts in real time.",
  },
  {
    icon: Share2,
    title: "3-Level Affiliate & Agent Network",
    desc: "Agents can invite sub-agents, set wholesale pricing margins, and earn automated cascading commissions into a dedicated withdrawable affiliate wallet.",
  },
  {
    icon: ShieldCheck,
    title: "MTN AFA & SIM Verification Services",
    desc: "Streamlined registration and number verification workflows to ensure accurate recipient delivery and minimize failed orders.",
  },
  {
    icon: Code2,
    title: "Developer REST API & Webhooks",
    desc: "Full programmatic access for fintech apps, bots, and enterprise portals to check balances, verify numbers, place orders, and receive real-time webhook updates.",
  },
];

export default function AboutPage() {
  return (
    <LegalPageShell
      currentSlug="about"
      title="About Toppify"
      badge="Company Overview"
      lastUpdated="Updated: December 2026"
      description="Toppify is a Ghana-based digital commerce and telecommunications services platform built to make mobile data distribution, reseller storefronts, and automated API fulfillment simple, transparent, and reliable."
    >
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">Who We Are</h2>
        <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          Operating through <strong>topit9.com</strong> (main reseller and management portal) and{" "}
          <strong>topiphy.com</strong> (customer-facing merchant storefronts), Toppify connects
          individuals, small businesses, and digital entrepreneurs to Ghana&apos;s major mobile
          networks. Our platform combines instant payment processing powered by{" "}
          <strong>Paystack</strong>, automated wallet accounting, live order tracking, and
          responsive local customer support.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {[
            { label: "Supported Networks", value: "MTN · Telecel · AT" },
            { label: "Payment Security", value: "Paystack Secured" },
            { label: "Support Availability", value: "24/7 Local Desk" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3.5"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {item.label}
              </div>
              <div className="mt-1 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          Our Products &amp; Services
        </h2>
        <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
          Toppify provides a complete suite of digital telecom, commerce, and settlement tools:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.title}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8]">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {svc.title}
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {svc.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          Why Businesses Trust Toppify
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#475569] dark:text-[#94A3B8]">
          {[
            "Transparent pricing with live order tracking",
            "Automated wallet top-ups & settlement ledger",
            "Prefix & MoMo account name verification",
            "Dedicated dispute resolution & refund policy",
            "Secure SMS OTP & email account recovery",
            "Real-time API & webhook integrations",
          ].map((point) => (
            <li key={point} className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-[#14B8A6] mt-0.5" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          <Wallet className="h-4 w-4 text-[#4F46E5] dark:text-[#818CF8]" />
          <span>Business &amp; Support Contact</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#475569] dark:text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>+233 57 509 78 72 (0575097872)</span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>alsweleinstein@gmail.com</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>Accra, Republic of Ghana</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>Monday – Sunday (24/7 Digital Dispatch)</span>
          </div>
        </div>
        <div className="pt-2 flex flex-wrap gap-2">
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <span>Create Free Account</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/store"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#252B3B] transition-colors"
          >
            <span>Browse Storefronts</span>
          </Link>
        </div>
      </section>
    </LegalPageShell>
  );
}
