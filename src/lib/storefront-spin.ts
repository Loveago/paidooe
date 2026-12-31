import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export const SPIN_POOL_PRICES_KEY = "storefront_spin_unit_prices";
export const SPIN_POOL_WIN_CHANCE_KEY = "storefront_spin_win_chance";

export const SPIN_PRIZE_SIZES = [1, 2, 3, 4, 5, 10] as const;
export type SpinPrizeSize = (typeof SPIN_PRIZE_SIZES)[number];

export interface SpinSizePriceConfig {
  priceGhs: number;
  enabled: boolean;
}

export type SpinUnitPricesMap = Record<number, SpinSizePriceConfig>;

export const DEFAULT_SPIN_UNIT_PRICES: SpinUnitPricesMap = {
  1: { priceGhs: 3.8, enabled: true },
  2: { priceGhs: 7.6, enabled: true },
  3: { priceGhs: 11.4, enabled: true },
  4: { priceGhs: 15.2, enabled: true },
  5: { priceGhs: 19.0, enabled: true },
  10: { priceGhs: 37.5, enabled: true },
};

export const DEFAULT_SPIN_WIN_CHANCE = 35; // 35% Win / 65% No Win

// Relative prize weights when multiple sizes are in stock — strongly favors 1 GB
export const BASE_PRIZE_WEIGHTS: Record<number, number> = {
  1: 50,
  2: 25,
  3: 12,
  4: 7,
  5: 4,
  10: 2,
};

const PRIZE_COLORS: Record<number, string> = {
  1: "#059669",
  2: "#4f46e5",
  3: "#0d9488",
  4: "#0284c7",
  5: "#7c3aed",
  10: "#d97706",
};

export interface StorefrontSpinPricingConfig {
  unitPrices: SpinUnitPricesMap;
  winChancePercent: number; // 1–100 (default 35)
}

export async function getStorefrontSpinPricingConfig(): Promise<StorefrontSpinPricingConfig> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [SPIN_POOL_PRICES_KEY, SPIN_POOL_WIN_CHANCE_KEY] } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const unitPrices: SpinUnitPricesMap = { ...DEFAULT_SPIN_UNIT_PRICES };
  const rawPrices = map.get(SPIN_POOL_PRICES_KEY);
  if (rawPrices) {
    try {
      const parsed = JSON.parse(rawPrices);
      if (parsed && typeof parsed === "object") {
        for (const gb of SPIN_PRIZE_SIZES) {
          const entry = parsed[String(gb)];
          if (entry && typeof entry === "object") {
            const p = Number(entry.priceGhs);
            unitPrices[gb] = {
              priceGhs: Number.isFinite(p) && p > 0 ? Math.round(p * 100) / 100 : DEFAULT_SPIN_UNIT_PRICES[gb].priceGhs,
              enabled: entry.enabled !== false,
            };
          } else if (typeof entry === "number" && entry > 0) {
            unitPrices[gb] = { priceGhs: Math.round(entry * 100) / 100, enabled: true };
          }
        }
      }
    } catch {
      // Keep defaults
    }
  }

  const rawWin = Number(map.get(SPIN_POOL_WIN_CHANCE_KEY));
  const winChancePercent =
    Number.isFinite(rawWin) && rawWin >= 1 && rawWin <= 95
      ? Math.round(rawWin * 100) / 100
      : DEFAULT_SPIN_WIN_CHANCE;

  return { unitPrices, winChancePercent };
}

export async function saveStorefrontSpinPricingConfig(input: {
  unitPrices?: Record<string, { priceGhs?: number; enabled?: boolean }>;
  winChancePercent?: number;
}): Promise<StorefrontSpinPricingConfig> {
  const current = await getStorefrontSpinPricingConfig();
  const nextPrices: SpinUnitPricesMap = { ...current.unitPrices };

  if (input.unitPrices && typeof input.unitPrices === "object") {
    for (const gb of SPIN_PRIZE_SIZES) {
      const raw = input.unitPrices[String(gb)];
      if (!raw) continue;
      const p = Number(raw.priceGhs);
      nextPrices[gb] = {
        priceGhs: Number.isFinite(p) && p > 0 ? Math.round(p * 100) / 100 : current.unitPrices[gb].priceGhs,
        enabled: raw.enabled !== false,
      };
    }
  }

  const rawWin = Number(input.winChancePercent);
  const nextWin =
    Number.isFinite(rawWin) && rawWin >= 1 && rawWin <= 95
      ? Math.round(rawWin * 100) / 100
      : current.winChancePercent;

  await prisma.$transaction([
    prisma.systemSetting.upsert({
      where: { key: SPIN_POOL_PRICES_KEY },
      create: { key: SPIN_POOL_PRICES_KEY, value: JSON.stringify(nextPrices) },
      update: { value: JSON.stringify(nextPrices) },
    }),
    prisma.systemSetting.upsert({
      where: { key: SPIN_POOL_WIN_CHANCE_KEY },
      create: { key: SPIN_POOL_WIN_CHANCE_KEY, value: String(nextWin) },
      update: { value: String(nextWin) },
    }),
  ]);

  return { unitPrices: nextPrices, winChancePercent: nextWin };
}

export interface WheelSegment {
  label: string;
  gb: number;
  outcome: string;
  color: string;
  text: string;
}

/**
 * Builds a dynamic wheel containing ONLY sizes with remaining > 0,
 * alternating with No Win wedges.
 */
export function buildDynamicSpinWheel(
  inStock: Array<{ gbAmount: number; remaining: number }>
): WheelSegment[] {
  const active = inStock
    .filter((s) => s.remaining > 0)
    .sort((a, b) => a.gbAmount - b.gbAmount);

  if (active.length === 0) return [];

  const segments: WheelSegment[] = [];
  active.forEach((item, idx) => {
    segments.push({
      label: "No Win",
      gb: 0,
      outcome: "NO_WIN",
      color: idx % 2 === 0 ? "#334155" : "#1e293b",
      text: "#f8fafc",
    });
    segments.push({
      label: `${item.gbAmount} GB`,
      gb: item.gbAmount,
      outcome: `WIN_${item.gbAmount}GB`,
      color: PRIZE_COLORS[item.gbAmount] ?? "#0ea5e9",
      text: "#ffffff",
    });
  });

  // Add an extra No Win + 1 GB pair if only 1 prize size is stocked so the wheel feels full (6 wedges)
  if (active.length === 1) {
    const only = active[0];
    segments.push(
      { label: "No Win", gb: 0, outcome: "NO_WIN", color: "#1e293b", text: "#f8fafc" },
      {
        label: `${only.gbAmount} GB`,
        gb: only.gbAmount,
        outcome: `WIN_${only.gbAmount}GB`,
        color: PRIZE_COLORS[only.gbAmount] ?? "#059669",
        text: "#ffffff",
      },
      { label: "No Win", gb: 0, outcome: "NO_WIN", color: "#334155", text: "#f8fafc" },
      {
        label: `${only.gbAmount} GB`,
        gb: only.gbAmount,
        outcome: `WIN_${only.gbAmount}GB`,
        color: PRIZE_COLORS[only.gbAmount] ?? "#059669",
        text: "#ffffff",
      }
    );
  }

  return segments;
}

/**
 * Cryptographically fair weighted roll over ONLY in-stock prizes.
 * Favors 1 GB highest when available.
 */
export function rollDynamicStoreSpin(
  inStock: Array<{ gbAmount: number; remaining: number }>,
  winChancePercent: number
): {
  outcome: string;
  gbWon: number;
  segmentIndex: number;
  segments: WheelSegment[];
} {
  const active = inStock
    .filter((s) => s.remaining > 0)
    .sort((a, b) => a.gbAmount - b.gbAmount);
  const segments = buildDynamicSpinWheel(active);

  if (active.length === 0 || segments.length === 0) {
    return { outcome: "NO_WIN", gbWon: 0, segmentIndex: 0, segments };
  }

  const clampedWin = Math.max(1, Math.min(95, winChancePercent || DEFAULT_SPIN_WIN_CHANCE));
  const winThreshold = Math.round(clampedWin * 100); // out of 10,000
  const roll = crypto.randomInt(0, 10_000);

  let gbWon = 0;
  let outcome = "NO_WIN";

  if (roll < winThreshold) {
    const weighted = active.map((s) => ({
      gbAmount: s.gbAmount,
      weight: BASE_PRIZE_WEIGHTS[s.gbAmount] ?? Math.max(1, Math.round(50 / Math.max(1, s.gbAmount))),
    }));
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
    let pick = crypto.randomInt(0, totalWeight);
    for (const w of weighted) {
      if (pick < w.weight) {
        gbWon = w.gbAmount;
        outcome = `WIN_${gbWon}GB`;
        break;
      }
      pick -= w.weight;
    }
  }

  const matches: number[] = [];
  segments.forEach((seg, idx) => {
    if (seg.gb === gbWon) matches.push(idx);
  });
  const segmentIndex = matches[crypto.randomInt(0, matches.length)] ?? 0;

  return { outcome, gbWon, segmentIndex, segments };
}

export interface SpinPurchaseItem {
  gbAmount: number;
  quantity: number;
  unitPriceGhs: number;
}

/**
 * Idempotently credits StorefrontSpinStock for a completed purchase record.
 */
export async function finalizeSpinPoolPurchase(
  purchaseId: string
): Promise<{ alreadyCompleted: boolean; credited: boolean }> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.storefrontSpinPurchase.updateMany({
      where: { id: purchaseId, status: "PENDING" },
      data: { status: "COMPLETED" },
    });
    if (updated.count === 0) {
      return { alreadyCompleted: true, credited: false };
    }

    const purchase = await tx.storefrontSpinPurchase.findUnique({
      where: { id: purchaseId },
    });
    if (!purchase) return { alreadyCompleted: false, credited: false };

    let items: SpinPurchaseItem[] = [];
    try {
      items = JSON.parse(purchase.itemsJson);
    } catch {
      items = [];
    }

    for (const item of items) {
      if (!item.gbAmount || !item.quantity || item.quantity <= 0) continue;
      await tx.storefrontSpinStock.upsert({
        where: {
          storefrontId_gbAmount: {
            storefrontId: purchase.storefrontId,
            gbAmount: item.gbAmount,
          },
        },
        create: {
          storefrontId: purchase.storefrontId,
          gbAmount: item.gbAmount,
          totalPurchased: item.quantity,
          remaining: item.quantity,
          reserved: 0,
          claimed: 0,
        },
        update: {
          totalPurchased: { increment: item.quantity },
          remaining: { increment: item.quantity },
        },
      });
    }

    return { alreadyCompleted: false, credited: true };
  });
}
