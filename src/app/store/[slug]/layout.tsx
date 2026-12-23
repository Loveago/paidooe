import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { syncStorefrontProducts } from "@/lib/storefront";
import { StoreChrome } from "@/components/store/store-chrome";
import { BroadcastPopup } from "@/components/broadcast/broadcast-popup";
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

  const title = storefront?.name ? `${storefront.name} · Reliable Bundles` : "Toppify Storefront";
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
          alt: storefront?.name || "Toppify Storefront",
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

  const [storefront, supportSetting, siteAnnouncementSetting] = await Promise.all([
    prisma.storefront.findUnique({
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
    }),
    prisma.systemSetting.findUnique({ where: { key: "support_whatsapp" } }),
    prisma.systemSetting.findUnique({ where: { key: "site_announcement" } }),
  ]);

  // Disabled/unknown stores: skip chrome; the page itself renders notFound().
  if (!storefront || storefront.status !== "ENABLED") {
    return <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0C0D10]">{children}</div>;
  }

  if (storefront.isActive) {
    await syncStorefrontProducts(storefront.id);
  }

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

  const effectiveWhatsApp = storefront.whatsapp || storefront.phone || supportSetting?.value || null;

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
      notice={storefront.notice?.trim() || siteAnnouncementSetting?.value?.trim() || undefined}
      networks={networks}
    >
      {children}
      <BroadcastPopup
        placement={storefront.user?.referredById ? "SUB_AGENT_STORE" : "AGENT_STORE"}
      />
    </StoreChrome>
  );
}
