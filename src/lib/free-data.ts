import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export const SPIN_ENABLED_KEY = "spin_and_win_enabled";

// 8 balanced segments on the wheel:
// No Win, No Win, 1 GB, 2 GB, No Win, No Win, 1 GB, 2 GB
export const SPIN_SEGMENTS = [
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "1 GB FREE", outcome: "WIN_1GB", gb: 1, color: "#059669", text: "#ffffff" },
  { label: "2 GB FREE", outcome: "WIN_2GB", gb: 2, color: "#4f46e5", text: "#ffffff" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#334155", text: "#f8fafc" },
  { label: "No Win", outcome: "NO_WIN", gb: 0, color: "#1e293b", text: "#cbd5e1" },
  { label: "1 GB FREE", outcome: "WIN_1GB", gb: 1, color: "#059669", text: "#ffffff" },
  { label: "2 GB FREE", outcome: "WIN_2GB", gb: 2, color: "#4f46e5", text: "#ffffff" },
] as const;

export type SpinOutcome = "NO_WIN" | "WIN_1GB" | "WIN_2GB";

/**
 * Cryptographically fair server-side roll:
 *   - 2 GB win rate: 0.02 (2%)  -> roll < 200 / 10000
 *   - 1 GB win rate: 0.08 (8%)  -> 200 <= roll < 1000 / 10000
 *   - No Win rate:   0.90 (90%) -> roll >= 1000 / 10000
 */
export function rollSpinOutcome(): {
  outcome: SpinOutcome;
  gbWon: number;
  segmentIndex: number;
} {
  const roll = crypto.randomInt(0, 10000);
  let outcome: SpinOutcome = "NO_WIN";
  let gbWon = 0;

  if (roll < 200) {
    outcome = "WIN_2GB";
    gbWon = 2;
  } else if (roll < 1000) {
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

export function generateFreeDataCode(gbAmount: number): string {
  const bytes = crypto.randomBytes(8);
  let rand = "";
  for (let i = 0; i < 8; i++) {
    rand += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  const tag = gbAmount === 2 ? "2G" : "1G";
  return `FREE-${tag}-${rand}`;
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
