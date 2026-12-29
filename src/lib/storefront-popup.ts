import { prisma } from "@/lib/prisma";

export interface StorefrontPopupConfig {
  enabled: boolean;
  title: string;
  message: string;
  imageUrl: string | null;
  buttonLabel: string;
  buttonUrl: string;
  updatedAt: string;
}

export function storefrontPopupKey(storefrontId: string): string {
  return `storefront_popup:${storefrontId}`;
}

export async function getStorefrontPopupConfig(
  storefrontId: string
): Promise<StorefrontPopupConfig | null> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: storefrontPopupKey(storefrontId) },
    select: { value: true },
  });
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      enabled: Boolean(parsed.enabled),
      title: String(parsed.title || "").slice(0, 120),
      message: String(parsed.message || "").slice(0, 800),
      imageUrl: parsed.imageUrl ? String(parsed.imageUrl) : null,
      buttonLabel: String(parsed.buttonLabel || "Got it").slice(0, 40),
      buttonUrl: String(parsed.buttonUrl || "").slice(0, 300),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}
