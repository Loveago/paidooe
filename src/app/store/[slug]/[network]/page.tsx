import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { fromPesewas, syncStorefrontProducts } from "@/lib/storefront";
import { getStorefrontPromoConfig, getEffectiveStorefrontPricePesewas } from "@/lib/storefront-promo";
import { getOrderAvailabilityStatus } from "@/lib/orders";
import {
  getNetworkAvailabilityState,
  getNetworkUnavailableReason,
  normalizeNetworkKey,
} from "@/lib/network-availability";
import { NetworkLogo } from "@/components/store/network-logo";
import { NETWORK_BRANDS, NETWORK_ORDER, ghs, networkBySlug, networkHref, storeHref } from "@/components/store/brands";
import { NetworkBuyForm } from "./buy-form";
import { Zap, ShieldCheck, CheckCircle2, ArrowLeft, Radio, Activity, Signal } from "lucide-react";
import type { NetworkProvider } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function NetworkPage({
  params,
}: {
  params: Promise<{ slug: string; network: string }>;
}) {
  const { slug, network: networkSlug } = await params;
  const network = networkBySlug(networkSlug);
  if (!network) notFound();

  const [storefront, featureSetting, availability] = await Promise.all([
    prisma.storefront.findUnique({ where: { slug } }),
    prisma.systemSetting.findUnique({ where: { key: "storefront_feature_enabled" } }),
    getOrderAvailabilityStatus(),
  ]);
  if (!storefront || storefront.status !== "ENABLED") notFound();
  if (!availability.available) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-8 shadow-sm">
          <h2 className="text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {availability.reason === "scheduled_offline" ? "Scheduled Off-Hours (GMT+0)" : "Ordering Temporarily Paused"}
          </h2>
          <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            {availability.message}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={storeHref(slug)}
              className="inline-flex h-10 items-center rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-5 text-xs font-semibold text-white transition-colors"
            >
              Back to store
            </Link>
            <Link
              href={storeHref(slug, "track")}
              className="inline-flex h-10 items-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] px-5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] transition-colors hover:bg-[#E2E8F0]/60 dark:hover:bg-[#252B3B]"
            >
              Track order
            </Link>
          </div>
        </div>
      </div>
    );
  }
  if (featureSetting?.value === "false") {
    return (
      <div className="mx-auto mt-20 max-w-md p-8 text-center bg-white dark:bg-[#11141D] rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] shadow-sm">
        <h2 className="text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">Storefronts Temporarily Paused</h2>
        <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
          Reseller storefront orders are currently paused by administration for scheduled maintenance. Please check back soon.
        </p>
      </div>
    );
  }

  if (!storefront.isActive) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-8 shadow-sm">
          <h2 className="text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">Store Temporarily Paused</h2>
          <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
            {storefront.name} is not accepting new orders at this time.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={storeHref(slug)}
              className="inline-flex h-10 items-center rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-5 text-xs font-semibold text-white transition-colors"
            >
              Back to store
            </Link>
            <Link
              href={storeHref(slug, "track")}
              className="inline-flex h-10 items-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] px-5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] transition-colors hover:bg-[#E2E8F0]/60 dark:hover:bg-[#252B3B]"
            >
              Track order
            </Link>
          </div>
        </div>
      </div>
    );
  }

  await syncStorefrontProducts(storefront.id);

  const [allActiveProducts, { networks: networkMap, reasons: networkReasons }] = await Promise.all([
    prisma.storefrontProduct.findMany({
      where: { storefrontId: storefront.id, isActive: true, dataPackage: { active: true } },
      include: { dataPackage: true },
    }),
    getNetworkAvailabilityState(),
  ]);

  const availableNetworks = NETWORK_ORDER.filter((n) =>
    allActiveProducts.some((p) => p.dataPackage.network === n)
  );

  const products = allActiveProducts.filter((p) => p.dataPackage.network === network);
  if (products.length === 0) notFound();

  const isNetworkAvailable = networkMap[normalizeNetworkKey(network)] !== false;
  const networkUnavailableReason = isNetworkAvailable
    ? null
    : getNetworkUnavailableReason(network, networkReasons);

  products.sort(
    (a, b) => a.dataPackage.gbAmount - b.dataPackage.gbAmount || a.sellingPrice - b.sellingPrice
  );
  const promoConfig = await getStorefrontPromoConfig(storefront.id);
  const prices = products.map((p) =>
    fromPesewas(getEffectiveStorefrontPricePesewas(p.sellingPrice, p.packageId, promoConfig))
  );
  const brand = NETWORK_BRANDS[network];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      {/* Navigation Breadcrumb & Carrier Quick Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
        <nav className="flex items-center gap-2 text-[#475569] dark:text-[#94A3B8] font-mono">
          <Link
            href={storeHref(slug)}
            className="flex items-center gap-1.5 font-semibold hover:text-[#4F46E5] dark:hover:text-[#6366F1] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1]" />
            <span>{storefront.name}</span>
          </Link>
          <span>/</span>
          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{brand.label} Bundles</span>
        </nav>

        {/* Carrier Quick Switcher Tabs */}
        {availableNetworks.length > 1 && (
          <div className="flex items-center gap-1 bg-white dark:bg-[#11141D] p-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B]">
            {availableNetworks.map((net) => {
              const b = NETWORK_BRANDS[net];
              const isCurrent = net === network;
              return (
                <Link
                  key={net}
                  href={networkHref(slug, net)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    isCurrent
                      ? "bg-[#4F46E5] text-white dark:bg-[#6366F1]"
                      : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C]"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${b.tile}`} />
                  <span>{b.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Carrier Showcase Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className={`h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-xl flex items-center justify-center p-3 border border-[#E2E8F0] dark:border-[#252B3B] ${brand.tile}`}>
              <NetworkLogo network={network} className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                {isNetworkAvailable ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    USSD Switch Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 dark:bg-rose-950/30 px-2.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    Unavailable
                  </span>
                )}
                <span className="text-xs font-mono text-[#475569] dark:text-[#94A3B8]">
                  {products.length} {isNetworkAvailable ? "packages online" : "packages paused"}
                </span>
              </div>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                {brand.label} Non-Expiry Bundles
              </h1>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                Direct SIM crediting across Ghana with automated Mobile Money confirmation.
              </p>
            </div>
          </div>

          {/* Pricing Highlight Pill */}
          <div className="sm:text-right shrink-0 bg-[#F8FAFC] dark:bg-[#090B10] p-4 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B]">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] block font-mono">
              Package Range
            </span>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              {ghs(Math.min(...prices))} <span className="text-sm font-normal text-[#475569] dark:text-[#94A3B8]">–</span> {ghs(Math.max(...prices))}
            </div>
            <span className="text-[11px] font-mono text-[#4F46E5] dark:text-[#60A5FA] flex items-center gap-1 sm:justify-end mt-0.5">
              <Zap className="h-3 w-3" /> Sub-2s Delivery
            </span>
          </div>
        </div>
      </div>

      {/* Main Packages & Buy Form */}
      <div className="mt-6">
        <NetworkBuyForm
          slug={slug}
          network={network}
          storeName={storefront.name}
          networkAvailable={isNetworkAvailable}
          networkUnavailableReason={networkUnavailableReason}
          products={products.map((p) => ({
            packageId: p.packageId,
            gbAmount: p.dataPackage.gbAmount,
            name: p.dataPackage.name,
            price: fromPesewas(
              getEffectiveStorefrontPricePesewas(p.sellingPrice, p.packageId, promoConfig)
            ),
            available: isNetworkAvailable,
            unavailableReason: networkUnavailableReason,
          }))}
        />
      </div>
    </div>
  );
}
