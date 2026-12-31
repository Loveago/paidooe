"use client";

import React, { useEffect, useState } from "react";
import { Disc, Lock } from "lucide-react";
import { Spinner } from "@/components/shared";
import { StorefrontSpinConfigCard } from "@/components/storefront/storefront-spin-config-card";
import { StorefrontSpinPoolCard } from "@/components/storefront/storefront-spin-pool-card";

export default function StorefrontSpinPage() {
  const [loading, setLoading] = useState(true);
  const [adminSpinEnabled, setAdminSpinEnabled] = useState(false);

  useEffect(() => {
    fetch("/api/storefront/spin-config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        setAdminSpinEnabled(Boolean(json?.adminSpinEnabled));
      })
      .catch(() => setAdminSpinEnabled(false))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-7 w-7 text-indigo-600" />
      </div>
    );
  }

  if (!adminSpinEnabled) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-10 text-center space-y-3 shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-black text-slate-900 dark:text-white">
          Spin &amp; Win Is Currently Disabled
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          The administrator has turned off Spin &amp; Win. Prize purchasing and storefront activation will become available again once it is enabled.
        </p>
      </div>
    );
  }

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
            Configure the minimum bundle size to unlock your store&apos;s Spin &amp; Win wheel, purchase prepaid prize stock, and monitor live available / unclaimed / claimed counts.
          </p>
        </div>
      </div>

      <StorefrontSpinConfigCard />
      <StorefrontSpinPoolCard />
    </div>
  );
}
