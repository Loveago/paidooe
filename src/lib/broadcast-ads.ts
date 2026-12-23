import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export type BroadcastPlacement =
  | "AGENT_DASHBOARD"
  | "AGENT_STORE"
  | "SUB_AGENT_DASHBOARD"
  | "SUB_AGENT_STORE";

export type BroadcastFrequency = "ONCE" | "EVERY_VISIT";

export interface BroadcastAd {
  id: string;
  title: string;
  content: string;
  imageUrl: string | null;
  durationHours: number;
  expiresAt: string;
  displayFrequency: BroadcastFrequency;
  maxDisplayCount: number;
  showAgentDashboard: boolean;
  showAgentStore: boolean;
  showSubAgentDashboard: boolean;
  showSubAgentStore: boolean;
  buttonLabel: string | null;
  buttonUrl: string | null;
  active: boolean;
  viewsCount: number;
  resetVersion: number;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "broadcast_ads_list";

export async function getAllBroadcastAds(): Promise<BroadcastAd[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: STORAGE_KEY },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? (parsed as BroadcastAd[]) : [];
  } catch {
    return [];
  }
}

export async function saveAllBroadcastAds(list: BroadcastAd[]): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: STORAGE_KEY },
    update: { value: JSON.stringify(list) },
    create: { key: STORAGE_KEY, value: JSON.stringify(list) },
  });
}

export async function getActiveBroadcastAdsForPlacement(
  placement: BroadcastPlacement
): Promise<BroadcastAd[]> {
  const all = await getAllBroadcastAds();
  const now = Date.now();
  return all.filter((ad) => {
    if (!ad.active) return false;
    const exp = Date.parse(ad.expiresAt);
    if (Number.isFinite(exp) && exp <= now) return false;
    if (placement === "AGENT_DASHBOARD") return Boolean(ad.showAgentDashboard);
    if (placement === "AGENT_STORE") return Boolean(ad.showAgentStore);
    if (placement === "SUB_AGENT_DASHBOARD") return Boolean(ad.showSubAgentDashboard);
    if (placement === "SUB_AGENT_STORE") return Boolean(ad.showSubAgentStore);
    return false;
  });
}

export function buildBroadcastAd(input: {
  title: string;
  content: string;
  imageUrl?: string | null;
  durationHours?: number;
  displayFrequency?: BroadcastFrequency;
  maxDisplayCount?: number;
  showAgentDashboard?: boolean;
  showAgentStore?: boolean;
  showSubAgentDashboard?: boolean;
  showSubAgentStore?: boolean;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  active?: boolean;
}): BroadcastAd {
  const now = new Date();
  const hours = Math.max(1, Math.min(8760, Math.floor(Number(input.durationHours) || 72)));
  const expiresAt = new Date(now.getTime() + hours * 3600_000).toISOString();
  const maxCount = Math.max(1, Math.min(1000, Math.floor(Number(input.maxDisplayCount) || 3)));
  const frequency: BroadcastFrequency =
    input.displayFrequency === "EVERY_VISIT" ? "EVERY_VISIT" : "ONCE";

  return {
    id: `BRD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    title: input.title.trim(),
    content: input.content.trim(),
    imageUrl: input.imageUrl?.trim() || null,
    durationHours: hours,
    expiresAt,
    displayFrequency: frequency,
    maxDisplayCount: maxCount,
    showAgentDashboard: Boolean(input.showAgentDashboard),
    showAgentStore: Boolean(input.showAgentStore),
    showSubAgentDashboard: Boolean(input.showSubAgentDashboard),
    showSubAgentStore: Boolean(input.showSubAgentStore),
    buttonLabel: input.buttonLabel?.trim() || null,
    buttonUrl: input.buttonUrl?.trim() || null,
    active: input.active !== false,
    viewsCount: 0,
    resetVersion: 1,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
