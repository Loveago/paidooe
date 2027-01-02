import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export const SPIN_ENABLED_KEY = "spin_and_win_enabled";
export const STOREFRONT_SPIN_ENABLED_KEY = "storefront_spin_and_win_enabled";
export const FREE_DATA_REDEEM_ENABLED_KEY = "free_data_redeem_enabled";
export const FREE_DATA_CLAIM_RULE_KEY = "free_data_claim_rule";
export const PROMO_BANNER_CONFIG_KEY = "free_data_promo_banner";

export type FreeDataClaimWindow = "ALL_TIME" | "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS";

export interface FreeDataClaimRule {
  enabled: boolean;
  minOrders: number;
  window: FreeDataClaimWindow;
  appliesTo: "ADMIN_ONLY" | "ALL_CODES";
}

export const DEFAULT_FREE_DATA_CLAIM_RULE: FreeDataClaimRule = {
  enabled: false,
  minOrders: 1,
  window: "ALL_TIME",
  appliesTo: "ADMIN_ONLY",
};

function sanitizeClaimRule(input?: Partial<FreeDataClaimRule> | null): FreeDataClaimRule {
  const win = input?.window;
  const window: FreeDataClaimWindow =
    win === "TODAY" || win === "LAST_7_DAYS" || win === "LAST_30_DAYS"
      ? win
      : "ALL_TIME";
  const appliesTo = input?.appliesTo === "ALL_CODES" ? "ALL_CODES" : "ADMIN_ONLY";
  return {
    enabled: Boolean(input?.enabled),
    minOrders: Math.max(1, Math.min(500, Math.floor(Number(input?.minOrders) || 1))),
    window,
    appliesTo,
  };
}

export async function getFreeDataClaimRule(): Promise<FreeDataClaimRule> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: FREE_DATA_CLAIM_RULE_KEY },
    select: { value: true },
  });
  if (!row?.value) return DEFAULT_FREE_DATA_CLAIM_RULE;
  try {
    return sanitizeClaimRule(JSON.parse(row.value));
  } catch {
    return DEFAULT_FREE_DATA_CLAIM_RULE;
  }
}

export async function saveFreeDataClaimRule(
  input: Partial<FreeDataClaimRule>
): Promise<FreeDataClaimRule> {
  const next = sanitizeClaimRule(input);
  await prisma.systemSetting.upsert({
    where: { key: FREE_DATA_CLAIM_RULE_KEY },
    create: { key: FREE_DATA_CLAIM_RULE_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });
  return next;
}

export function claimWindowSince(window: FreeDataClaimWindow): Date | null {
  const now = new Date();
  if (window === "TODAY") {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    return start;
  }
  if (window === "LAST_7_DAYS") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (window === "LAST_30_DAYS") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return null;
}

export function claimWindowLabel(window: FreeDataClaimWindow): string {
  if (window === "TODAY") return "today";
  if (window === "LAST_7_DAYS") return "in the last 7 days";
  if (window === "LAST_30_DAYS") return "in the last 30 days";
  return "";
}

export interface PromoBannerConfig {
  title: string;
  requiredOrders: number;
  windowStartHour: number; // 0-23 (default 12 = 12:00 PM)
  windowEndHour: number;   // 0-23 (default 18 = 6:00 PM)
  windowStartText?: string; // Optional free-text label override
  windowEndText?: string;   // Optional free-text label override
  channelUrl: string;
  howItWorks: string;
  resetVersion?: number;
}

export const DEFAULT_PROMO_BANNER: PromoBannerConfig = {
  title: "Afternoon promo code drops soon",
  requiredOrders: 5,
  windowStartHour: 12,
  windowEndHour: 18,
  windowStartText: "",
  windowEndText: "",
  channelUrl: "",
  howItWorks:
    "Place the required number of orders during the promo window to qualify for free MTN data promo codes dropped in our channel. Redeem codes on Buy Now → Free Data.",
  resetVersion: 1,
};

export async function getPromoBannerConfig(): Promise<PromoBannerConfig> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: PROMO_BANNER_CONFIG_KEY },
    select: { value: true },
  });
  if (!row?.value) return DEFAULT_PROMO_BANNER;
  try {
    const p = JSON.parse(row.value);
    return {
      title: String(p?.title || DEFAULT_PROMO_BANNER.title).slice(0, 120),
      requiredOrders: Math.max(1, Math.min(100, Math.floor(Number(p?.requiredOrders) || 5))),
      windowStartHour: Math.max(0, Math.min(23, Math.floor(Number(p?.windowStartHour ?? 12)))),
      windowEndHour: Math.max(1, Math.min(24, Math.floor(Number(p?.windowEndHour ?? 18)))),
      windowStartText: String(p?.windowStartText ?? "").trim().slice(0, 80),
      windowEndText: String(p?.windowEndText ?? "").trim().slice(0, 80),
      channelUrl: String(p?.channelUrl || "").trim().slice(0, 300),
      howItWorks: String(p?.howItWorks || DEFAULT_PROMO_BANNER.howItWorks).slice(0, 500),
      resetVersion: Math.max(1, Math.floor(Number(p?.resetVersion) || 1)),
    };
  } catch {
    return DEFAULT_PROMO_BANNER;
  }
}

export async function savePromoBannerConfig(
  input: Partial<PromoBannerConfig>
): Promise<PromoBannerConfig> {
  const existing = await getPromoBannerConfig();
  const next: PromoBannerConfig = {
    title: String(input.title || DEFAULT_PROMO_BANNER.title).trim().slice(0, 120),
    requiredOrders: Math.max(1, Math.min(100, Math.floor(Number(input.requiredOrders) || 5))),
    windowStartHour: Math.max(0, Math.min(23, Math.floor(Number(input.windowStartHour ?? 12)))),
    windowEndHour: Math.max(1, Math.min(24, Math.floor(Number(input.windowEndHour ?? 18)))),
    windowStartText: String(input.windowStartText ?? "").trim().slice(0, 80),
    windowEndText: String(input.windowEndText ?? "").trim().slice(0, 80),
    channelUrl: String(input.channelUrl || "").trim().slice(0, 300),
    howItWorks: String(input.howItWorks || DEFAULT_PROMO_BANNER.howItWorks).trim().slice(0, 500),
    resetVersion:
      typeof input.resetVersion === "number" && Number.isFinite(input.resetVersion) && input.resetVersion >= 1
        ? Math.floor(input.resetVersion)
        : existing.resetVersion ?? 1,
  };
  await prisma.systemSetting.upsert({
    where: { key: PROMO_BANNER_CONFIG_KEY },
    create: { key: PROMO_BANNER_CONFIG_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });
  return next;
}

// 14 balanced segments on the wheel:
// Alternating No Win wedges with 1 GB, 2 GB, 3 GB, 4 GB, 5 GB, 10 GB, and 50 GB prizes
export const SPIN_SEGMENTS = [
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "1 GB FREE", outcome: "WIN_1GB", gb: 1, color: "#059669", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "3 GB FREE", outcome: "WIN_3GB", gb: 3, color: "#0d9488", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "2 GB FREE", outcome: "WIN_2GB", gb: 2, color: "#4f46e5", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "4 GB FREE", outcome: "WIN_4GB", gb: 4, color: "#0284c7", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "5 GB FREE", outcome: "WIN_5GB", gb: 5, color: "#7c3aed", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "10 GB FREE", outcome: "WIN_10GB", gb: 10, color: "#d97706", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "50 GB FREE", outcome: "WIN_50GB", gb: 50, color: "#e11d48", text: "#ffffff" },
] as const;

export type SpinOutcome =
  | "NO_WIN"
  | "WIN_1GB"
  | "WIN_2GB"
  | "WIN_3GB"
  | "WIN_4GB"
  | "WIN_5GB"
  | "WIN_10GB"
  | "WIN_50GB";

/**
 * Cryptographically fair server-side roll out of 100,000,000 (ultra-rare wins):
 *   - 50 GB: 1 / 100,000,000         -> 0.000001%  (1 in 100M)
 *   - 10 GB: 10 / 100,000,000        -> 0.00001%   (1 in 10M)
 *   - 5 GB:  50 / 100,000,000        -> 0.00005%   (1 in 2M)
 *   - 4 GB:  100 / 100,000,000       -> 0.0001%    (1 in 1M)
 *   - 3 GB:  500 / 100,000,000       -> 0.0005%    (1 in 200k)
 *   - 2 GB:  5,000 / 100,000,000     -> 0.005%     (1 in 20k)
 *   - 1 GB:  100,000 / 100,000,000   -> 0.1%       (1 in 1k)
 *   - No Win: 99,894,339 / 100,000,000 -> ~99.894%
 */
export function rollSpinOutcome(): {
  outcome: SpinOutcome;
  gbWon: number;
  segmentIndex: number;
} {
  const roll = crypto.randomInt(0, 100_000_000);
  let outcome: SpinOutcome = "NO_WIN";
  let gbWon = 0;

  if (roll < 1) {
    outcome = "WIN_50GB";
    gbWon = 50;
  } else if (roll < 11) {
    outcome = "WIN_10GB";
    gbWon = 10;
  } else if (roll < 61) {
    outcome = "WIN_5GB";
    gbWon = 5;
  } else if (roll < 161) {
    outcome = "WIN_4GB";
    gbWon = 4;
  } else if (roll < 661) {
    outcome = "WIN_3GB";
    gbWon = 3;
  } else if (roll < 5_661) {
    outcome = "WIN_2GB";
    gbWon = 2;
  } else if (roll < 105_661) {
    outcome = "WIN_1GB";
    gbWon = 1;
  }

  const matchingIndexes: number[] = [];
  SPIN_SEGMENTS.forEach((seg, idx) => {
    if (seg.outcome === outcome) matchingIndexes.push(idx);
  });
  const segmentIndex =
    matchingIndexes[crypto.randomInt(0, matchingIndexes.length)] ?? 0;

  return { outcome, gbWon, segmentIndex };
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateFreeDataCode(_gbAmount?: number): string {
  const bytes = crypto.randomBytes(8);
  let rand = "";
  for (let i = 0; i < 8; i++) {
    rand += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return `FREE-${rand}`;
}

export function todaySpinDateUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nextUtcMidnightISO(): string {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

export async function isSpinEnabled(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: SPIN_ENABLED_KEY },
    select: { value: true },
  });
  return row?.value !== "false";
}

export async function setSpinEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: SPIN_ENABLED_KEY },
    create: { key: SPIN_ENABLED_KEY, value: enabled ? "true" : "false" },
    update: { value: enabled ? "true" : "false" },
  });
  return enabled;
}

/**
 * Separate toggle for Agent Storefront Spin & Win.
 * Returns true ONLY when both the master Spin & Win toggle AND the storefront toggle are ON.
 */
export async function isStorefrontSpinEnabled(): Promise<boolean> {
  const [masterEnabled, row] = await Promise.all([
    isSpinEnabled(),
    prisma.systemSetting.findUnique({
      where: { key: STOREFRONT_SPIN_ENABLED_KEY },
      select: { value: true },
    }),
  ]);
  return masterEnabled && row?.value !== "false";
}

export async function isStorefrontSpinToggleRaw(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: STOREFRONT_SPIN_ENABLED_KEY },
    select: { value: true },
  });
  return row?.value !== "false";
}

export async function setStorefrontSpinEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: STOREFRONT_SPIN_ENABLED_KEY },
    create: { key: STOREFRONT_SPIN_ENABLED_KEY, value: enabled ? "true" : "false" },
    update: { value: enabled ? "true" : "false" },
  });
  return enabled;
}

export async function isFreeDataRedeemEnabled(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: FREE_DATA_REDEEM_ENABLED_KEY },
    select: { value: true },
  });
  return row?.value !== "false";
}

export async function setFreeDataRedeemEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: FREE_DATA_REDEEM_ENABLED_KEY },
    create: { key: FREE_DATA_REDEEM_ENABLED_KEY, value: enabled ? "true" : "false" },
    update: { value: enabled ? "true" : "false" },
  });
  return enabled;
}

export interface StorefrontSpinConfig {
  enabled: boolean;
  distributeEnabled: boolean;
  ruleMode: "MIN_GB" | "EVERY_N_ORDERS" | "PERIOD_COUNT";
  minGbAmount: number;
  requiredOrders: number;
  windowDays: number;
}

const DEFAULT_SF_SPIN_CFG: StorefrontSpinConfig = {
  enabled: false,
  distributeEnabled: false,
  ruleMode: "MIN_GB",
  minGbAmount: 2,
  requiredOrders: 1,
  windowDays: 1,
};

export function storefrontSpinConfigKey(storefrontId: string): string {
  return `storefront_spin_config:${storefrontId}`;
}

export async function getStorefrontSpinConfig(
  storefrontId: string
): Promise<StorefrontSpinConfig> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: storefrontSpinConfigKey(storefrontId) },
    select: { value: true },
  });
  if (!row?.value) return DEFAULT_SF_SPIN_CFG;
  try {
    const p = JSON.parse(row.value);
    return {
      enabled: Boolean(p?.enabled),
      distributeEnabled: false,
      ruleMode: "MIN_GB",
      minGbAmount: Math.max(1, Math.min(500, Math.floor(Number(p?.minGbAmount) || 2))),
      requiredOrders: Math.max(1, Math.min(100, Math.floor(Number(p?.requiredOrders) || 1))),
      windowDays: Math.max(1, Math.min(365, Math.floor(Number(p?.windowDays) || 1))),
    };
  } catch {
    return DEFAULT_SF_SPIN_CFG;
  }
}
