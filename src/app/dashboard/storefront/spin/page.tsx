"use client";

import React from "react";
import { Disc } from "lucide-react";
import { StorefrontSpinConfigCard } from "@/components/storefront/storefront-spin-config-card";
import { StorefrontSpinPoolCard } from "@/components/storefront/storefront-spin-pool-card";

export default function StorefrontSpinPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <Disc className="h-3.5 w-3.5" />
            Customer Rewards
          </span>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Storefront Spin &amp; Win
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Configure who qualifies for your store&apos;s Spin &amp; Win wheel, purchase prepaid prize stock, and monitor live available / unclaimed / claimed counts.
          </p>
        </div>
      </div>

      <StorefrontSpinConfigCard />
      <StorefrontSpinPoolCard />
    </div>
  );
}
