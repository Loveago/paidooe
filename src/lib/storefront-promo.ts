import { prisma } from "@/lib/prisma";

export interface StorefrontPromoConfig {
  enabled: boolean;
  /** Map of packageId -> promo price in pesewas */
  prices: Record<string, number>;
  showCountdown: boolean;
  promoTitle: string;
  promoSubtitle: string;
  promoEndsAt: string | null;
  updatedAt: string;
}

export function storefrontPromoKey(storefrontId: string): string {
  return `storefront_promo_pricing:${storefrontId}`;
}

export async function getStorefrontPromoConfig(
  storefrontId: string
): Promise<StorefrontPromoConfig> {
  if (!storefrontId) {
    return {
      enabled: false,
      prices: {},
      showCountdown: false,
      promoTitle: "Promo — limited time!",
      promoSubtitle: "",
      promoEndsAt: null,
      updatedAt: new Date().toISOString(),
    };
  }
  const row = await prisma.systemSetting.findUnique({
    where: { key: storefrontPromoKey(storefrontId) },
    select: { value: true },
  });
  if (!row?.value) {
    return {
      enabled: false,
      prices: {},
      showCountdown: false,
      promoTitle: "Promo — limited time!",
      promoSubtitle: "",
      promoEndsAt: null,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    const parsed = JSON.parse(row.value);
    const prices: Record<string, number> = {};
    if (parsed?.prices && typeof parsed.prices === "object") {
      for (const [k, v] of Object.entries(parsed.prices)) {
        const num = Math.round(Number(v));
        if (k && Number.isFinite(num) && num > 0) {
          prices[k] = num;
        }
      }
    }
    return {
      enabled: Boolean(parsed?.enabled),
      prices,
      showCountdown: Boolean(parsed?.showCountdown),
      promoTitle: String(parsed?.promoTitle || "Promo — limited time!").slice(0, 120),
      promoSubtitle: String(parsed?.promoSubtitle || "").slice(0, 300),
      promoEndsAt: parsed?.promoEndsAt ? String(parsed.promoEndsAt) : null,
      updatedAt: String(parsed?.updatedAt || new Date().toISOString()),
    };
  } catch {
    return {
      enabled: false,
      prices: {},
      showCountdown: false,
      promoTitle: "Promo — limited time!",
      promoSubtitle: "",
      promoEndsAt: null,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function getEffectiveStorefrontPricePesewas(
  regularPricePesewas: number,
  packageId: string,
  promo: StorefrontPromoConfig | null | undefined
): number {
  if (promo?.enabled) {
    const p = promo.prices?.[packageId];
    if (typeof p === "number" && Number.isFinite(p) && p > 0) {
      return p;
    }
  }
  return regularPricePesewas;
}

export async function saveStorefrontPromoConfig(
  storefrontId: string,
  input: {
    enabled?: boolean;
    prices?: Record<string, number | null>;
    showCountdown?: boolean;
    promoTitle?: string;
    promoSubtitle?: string;
    promoEndsAt?: string | null;
  }
): Promise<StorefrontPromoConfig> {
  const existing = await getStorefrontPromoConfig(storefrontId);
  const nextPrices: Record<string, number> = { ...existing.prices };

  if (input.prices && typeof input.prices === "object") {
    for (const [pkgId, pesewas] of Object.entries(input.prices)) {
      if (!pkgId) continue;
      if (pesewas === null || !Number.isFinite(Number(pesewas)) || Number(pesewas) <= 0) {
        delete nextPrices[pkgId];
      } else {
        nextPrices[pkgId] = Math.round(Number(pesewas));
      }
    }
  }

  const next: StorefrontPromoConfig = {
    enabled: typeof input.enabled === "boolean" ? input.enabled : existing.enabled,
    prices: nextPrices,
    showCountdown:
      typeof input.showCountdown === "boolean" ? input.showCountdown : existing.showCountdown,
    promoTitle:
      typeof input.promoTitle === "string"
        ? input.promoTitle.trim().slice(0, 120) || "Promo — limited time!"
        : existing.promoTitle,
    promoSubtitle:
      typeof input.promoSubtitle === "string"
        ? input.promoSubtitle.trim().slice(0, 300)
        : existing.promoSubtitle,
    promoEndsAt:
      "promoEndsAt" in input
        ? input.promoEndsAt
          ? String(input.promoEndsAt)
          : null
        : existing.promoEndsAt,
    updatedAt: new Date().toISOString(),
  };

  const key = storefrontPromoKey(storefrontId);
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });

  return next;
}
