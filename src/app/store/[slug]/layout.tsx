import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { syncStorefrontProducts } from "@/lib/storefront";
import { StoreChrome } from "@/components/store/store-chrome";
import { BroadcastPopup } from "@/components/broadcast/broadcast-popup";
import { StorefrontPopupModal } from "@/components/storefront/storefront-popup-modal";
import { getStorefrontPopupConfig } from "@/lib/storefront-popup";
import { getStorefrontPromoConfig } from "@/lib/storefront-promo";
import { getStorefrontSpinConfig } from "@/lib/free-data";
import { PromoCountdownBanner } from "@/components/promo/promo-countdown-banner";
import { NETWORK_ORDER } from "@/components/store/brands";
import type { NetworkProvider } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const storefront = await prisma.storefront.findUnique({
    where: { slug },
    select: { name: true, description: true, logoUrl: true },
  });

  const title = storefront?.name ? `${storefront.name} · Reliable Bundles` : "Online Data Store";
  const description = storefront?.description || "Reliable automated telecom data bundles delivered directly to your SIM.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [
        {
          url: storefront?.logoUrl && storefront.logoUrl.startsWith("http")
            ? storefront.logoUrl
            : "/icon.png",
          width: 512,
          height: 512,
          alt: storefront?.name || "Online Data Store",
        },
      ],
    },
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
  };
}

export default async function StoreLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const storefront = await prisma.storefront.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      logoUrl: true,
      phone: true,
      whatsapp: true,
      whatsappGroupLink: true,
      email: true,
      location: true,
      contactText: true,
      whatsappLabel: true,
      notice: true,
      status: true,
      isActive: true,
      user: { select: { referredById: true } },
    },
  });

  // Disabled/unknown stores: skip chrome; the page itself renders notFound().
  if (!storefront || storefront.status !== "ENABLED") {
    return <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0C0D10]">{children}</div>;
  }

  if (storefront.isActive) {
    await syncStorefrontProducts(storefront.id);
  }
  const [storefrontPopup, storefrontPromo, storefrontSpin] = await Promise.all([
    getStorefrontPopupConfig(storefront.id),
    getStorefrontPromoConfig(storefront.id),
    getStorefrontSpinConfig(storefront.id),
  ]);
  const freeClaimEnabled = Boolean(storefrontSpin.enabled || storefrontSpin.distributeEnabled);

  const rows = storefront.isActive
    ? await prisma.dataPackage.findMany({
        where: {
          active: true,
          storefrontProducts: { some: { storefrontId: storefront.id, isActive: true } },
        },
        select: { network: true },
        distinct: ["network"],
      })
    : [];
  const networks = rows
    .map((r) => r.network as NetworkProvider)
    .sort((a, b) => NETWORK_ORDER.indexOf(a) - NETWORK_ORDER.indexOf(b));

  const effectiveWhatsApp = storefront.whatsapp || storefront.phone || null;

  return (
    <StoreChrome
      name={storefront.name}
      slug={storefront.slug}
      description={storefront.description}
      logoUrl={storefront.logoUrl}
      whatsapp={effectiveWhatsApp}
      whatsappGroupLink={storefront.whatsappGroupLink}
      email={storefront.email}
      location={storefront.location}
      contactText={storefront.contactText}
      whatsappLabel={storefront.whatsappLabel}
      notice={storefront.notice?.trim() || undefined}
      networks={networks}
      freeClaimEnabled={freeClaimEnabled}
    >
      {storefrontPromo.enabled && storefrontPromo.showCountdown && storefrontPromo.promoEndsAt && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <PromoCountdownBanner
            title={storefrontPromo.promoTitle}
            subtitle={storefrontPromo.promoSubtitle}
            endsAt={storefrontPromo.promoEndsAt}
          />
        </div>
      )}
      {children}
      {storefrontPopup?.enabled && (
        <StorefrontPopupModal storefrontSlug={storefront.slug} popup={storefrontPopup} />
      )}
      <BroadcastPopup
        placement={storefront.user?.referredById ? "SUB_AGENT_STORE" : "AGENT_STORE"}
      />
    </StoreChrome>
  );
}
