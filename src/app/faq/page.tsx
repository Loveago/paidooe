import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/legal-page-shell";
import { HelpCircle, Phone, Mail } from "lucide-react";

export const metadata: Metadata = {
  title: "FAQs — Toppify",
  description:
    "Frequently asked questions about ordering data bundles, Paystack payments, delivery times, refunds, storefronts, and reseller accounts on Toppify.",
};

const FAQ_ITEMS = [
  {
    q: "What services does Toppify offer?",
    a: "Toppify offers automated mobile data bundle distribution for MTN Ghana, Telecel (formerly Vodafone), AirtelTigo iShare, and AT Big Time, as well as bulk order dispatch, custom reseller storefronts, MTN AFA registration, a 3-level affiliate network, and developer REST API access.",
  },
  {
    q: "How long does data bundle delivery take?",
    a: "Most orders are dispatched automatically within minutes of payment confirmation. During peak telecom network maintenance windows, delivery may take slightly longer. You can track every order live from your dashboard or the storefront tracking page.",
  },
  {
    q: "What payment methods are accepted?",
    a: "All online payments and wallet top-ups are securely processed through Paystack, supporting Mobile Money (MTN MoMo, Telecel Cash, AirtelTigo Money) and bank cards in Ghana Cedis (GHS).",
  },
  {
    q: "What happens if I enter a wrong or ported phone number?",
    a: "Before payment, Toppify checks the phone number prefix against the selected network and warns you if it appears to belong to another carrier. Please confirm your recipient number carefully — once a bundle is successfully delivered to a valid SIM, it cannot be reversed by the telecom operator.",
  },
  {
    q: "What is your refund and cancellation policy?",
    a: "If an order fails before delivery or is cancelled before processing begins, the full amount is refunded to your wallet (or via original payment review for storefront purchases). Successfully delivered bundles are non-refundable. Full details are available on our Refund & Cancellation Policy page.",
  },
  {
    q: "How do I check my order status or report a delayed bundle?",
    a: "Storefront buyers can use the Track Order page with their order reference. Registered users can view live status updates under Orders in the dashboard and submit a delivery report if a bundle has not arrived after the expected window.",
  },
  {
    q: "Can I sell data bundles under my own brand?",
    a: "Yes. Every registered Toppify user can apply for a branded storefront on topiphy.com, configure their own retail selling prices, receive customer payments via Paystack, and request Mobile Money payouts from their storefront wallet.",
  },
  {
    q: "How does the Affiliate Network work?",
    a: "You can share your referral link to invite sub-agents and set custom wholesale prices for your downline. Toppify supports cascading commissions up to 3 levels deep, credited to a separate affiliate wallet that can be withdrawn via Mobile Money or transferred to your main/storefront wallet.",
  },
  {
    q: "Do you offer an API for developers and businesses?",
    a: "Yes. Toppify provides a documented REST API with webhook support so developers, fintech platforms, and businesses can automate bundle orders, verify numbers, and inspect wallet balances programmatically.",
  },
  {
    q: "How do I contact customer support?",
    a: "Our support team is available via phone/WhatsApp on 0575097872 (+233 57 509 78 72), email at alsweleinstein@gmail.com, or the live chat widget inside your dashboard.",
  },
];

export default function FaqPage() {
  return (
    <LegalPageShell
      currentSlug="faq"
      title="Frequently Asked Questions"
      badge="Help Center"
      lastUpdated="Updated: December 2026"
      description="Clear answers to common questions about Toppify's services, Paystack payments, order delivery, refunds, storefronts, and reseller tools."
    >
      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => (
          <details
            key={item.q}
            open={idx === 0}
            className="group rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4 transition-colors open:border-[#4F46E5]/40 dark:open:border-[#6366F1]/40"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              <span className="flex items-center gap-2.5">
                <HelpCircle className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-[#818CF8]" />
                <span>{item.q}</span>
              </span>
              <span className="text-lg leading-none text-[#64748B] transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-3 pl-6 text-xs sm:text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {item.a}
            </p>
          </details>
        ))}
      </div>

      <section className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          Still have questions?
        </h2>
        <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
          Reach out to our support team anytime or review our{" "}
          <Link href="/refund-policy" className="font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:underline">
            Refund &amp; Cancellation Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:underline">
            Terms of Service
          </Link>
          .
        </p>
        <div className="flex flex-wrap gap-4 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          <span className="inline-flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-[#0D9488]" /> 0575097872
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-[#0D9488]" /> alsweleinstein@gmail.com
          </span>
        </div>
      </section>
    </LegalPageShell>
  );
}
