import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { StorefrontBlacklistCard } from "@/components/storefront/storefront-blacklist-card";
import { Ban } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function StorefrontBlacklistPage() {
  const user = await requireUser();
  const storefront = await requireActiveStorefront(user.id);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <Ban className="h-3.5 w-3.5" />
              Storefront Access Control
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {storefront.name} · Blacklist
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
            Block specific phone numbers from placing orders on your storefront. Blocked numbers can still purchase from other storefronts unless blacklisted globally by an administrator.
          </p>
        </div>
      </div>

      <StorefrontBlacklistCard />
    </div>
  );
}
