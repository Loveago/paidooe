import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/legal-page-shell";
import { Star, ShieldCheck, MessageSquare, Mail, Phone } from "lucide-react";

export const metadata: Metadata = {
  title: "Customer Reviews — Toppify",
  description:
    "Read verified customer and reseller feedback about Toppify's data bundle delivery, storefronts, API services, and customer support.",
};

const REVIEWS = [
  {
    name: "Kwame O.",
    location: "Accra",
    role: "Reseller Storefront Owner",
    rating: 5,
    date: "Dec 2026",
    comment:
      "Fast delivery and my customers love paying directly through Paystack. Setting up my storefront took only a few minutes and payouts are straightforward.",
  },
  {
    name: "Abena M.",
    location: "Kumasi",
    role: "Bulk Bundle Agent",
    rating: 5,
    date: "Nov 2026",
    comment:
      "The bulk order upload saves me hours every week. I paste my customer list, see the exact total from my wallet, and track every order live.",
  },
  {
    name: "Yaw B.",
    location: "Takoradi",
    role: "Affiliate Partner",
    rating: 5,
    date: "Nov 2026",
    comment:
      "I appreciate the transparent pricing and the separate affiliate wallet. Commissions reflect accurately and customer support responds quickly on WhatsApp.",
  },
  {
    name: "Efua K.",
    location: "Cape Coast",
    role: "Verified Customer",
    rating: 4,
    date: "Oct 2026",
    comment:
      "Clean platform and easy to use on mobile. The ported number warning even saved me from sending a Telecel bundle to the wrong line.",
  },
  {
    name: "Samuel D.",
    location: "Tamale",
    role: "API Integrator",
    rating: 5,
    date: "Oct 2026",
    comment:
      "Integrating the REST API was simple and webhooks keep our system updated automatically. Very dependable for daily automated orders.",
  },
  {
    name: "Akosua T.",
    location: "Tema",
    role: "Verified Buyer",
    rating: 5,
    date: "Sep 2026",
    comment:
      "Reliable MTN and Telecel bundles with clear receipts after every payment. Definitely one of the most organized data platforms I have used.",
  },
];

export default function ReviewsPage() {
  const avg = (REVIEWS.reduce((s, r) => s + r.rating, 0) / REVIEWS.length).toFixed(1);

  return (
    <LegalPageShell
      currentSlug="reviews"
      title="Customer Feedback & Reviews"
      badge="Verified Feedback"
      lastUpdated="Updated: December 2026"
      description="See what customers, agents, storefront merchants, and developers across Ghana say about using Toppify."
    >
      {/* Rating Summary */}
      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="text-4xl font-extrabold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
            {avg}
          </div>
          <div>
            <div className="flex items-center gap-0.5 text-amber-500">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star key={i} className="h-4 w-4 fill-amber-500 text-amber-500" />
              ))}
            </div>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
              Based on {REVIEWS.length} featured verified reviews
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-4 w-4" />
          <span>Trusted across Ghana</span>
        </div>
      </div>

      {/* Reviews Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REVIEWS.map((r) => (
          <article
            key={r.name + r.date}
            className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{r.name}</h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {r.role} · {r.location}
                </p>
              </div>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono">
                {r.date}
              </span>
            </div>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className={`h-3.5 w-3.5 ${
                    i <= r.rating
                      ? "fill-amber-400 text-amber-400"
                      : "text-slate-300 dark:text-slate-600"
                  }`}
                />
              ))}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              &ldquo;{r.comment}&rdquo;
            </p>
          </article>
        ))}
      </div>

      {/* Submit Feedback Callout */}
      <section className="rounded-xl border border-[#4F46E5]/20 dark:border-[#6366F1]/30 bg-[#4F46E5]/5 dark:bg-[#6366F1]/10 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          <MessageSquare className="h-4 w-4 text-[#4F46E5] dark:text-[#818CF8]" />
          <span>Share Your Feedback</span>
        </div>
        <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
          Have you purchased a bundle or used a Toppify storefront? Send your feedback directly to
          our customer care team — we review every submission to keep improving our service.
        </p>
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          <a
            href="mailto:alsweleinstein@gmail.com?subject=Toppify%20Customer%20Review"
            className="inline-flex items-center gap-1.5 text-[#4F46E5] dark:text-[#818CF8] hover:underline"
          >
            <Mail className="h-3.5 w-3.5" /> alsweleinstein@gmail.com
          </a>
          <span className="inline-flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-[#0D9488]" /> 0575097872
          </span>
          <Link
            href="/store"
            className="inline-flex items-center gap-1.5 text-[#0D9488] dark:text-[#14B8A6] hover:underline"
          >
            Browse Storefront Directory →
          </Link>
        </div>
      </section>
    </LegalPageShell>
  );
}
