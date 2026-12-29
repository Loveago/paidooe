import { prisma } from "@/lib/prisma";

export type WithdrawalFeeType = "PERCENT" | "FIXED";

export interface WithdrawalSettings {
  enabled: boolean;
  autoApprove: boolean;
  minWithdrawalGHS: number;
  maxWithdrawalGHS: number;
  minWithdrawalPercent: number; // 0 = disabled; e.g. 80 = must withdraw >= 80% of withdrawable balance for MoMo
  feeType: WithdrawalFeeType;
  feePercent: number;
  feeFixedGHS: number;
}

const DEFAULT_MIN_WITHDRAWAL = 50;
const DEFAULT_MAX_WITHDRAWAL = 10000;
const DEFAULT_MIN_WITHDRAWAL_PERCENT = 0;
const DEFAULT_FEE_PERCENT = 0;
const DEFAULT_FEE_FIXED = 1;

/**
 * Computes the effective minimum and maximum allowed MoMo withdrawal amounts
 * given a user's current withdrawable balance and the admin's rules.
 *
 * Example: balance=1000, minWithdrawalGHS=100, maxWithdrawalGHS=2000, minWithdrawalPercent=80
 *   -> compulsoryPercentMinGHS = 800
 *   -> effectiveMinGHS = 800
 *   -> maxAllowedGHS = 1000
 *   User must withdraw between 800.00 and 1000.00.
 *
 * Safety clamp: if compulsory % exceeds maxWithdrawalGHS (e.g. balance=3000, 80%=2400, max=2000),
 * effectiveMinGHS clamps to maxAllowedGHS (2000) so the user is never locked out of withdrawing.
 */
export function computeEffectiveMinWithdrawal(
  balanceGHS: number,
  settings: Pick<WithdrawalSettings, "minWithdrawalGHS" | "maxWithdrawalGHS" | "minWithdrawalPercent">
): {
  effectiveMinGHS: number;
  maxAllowedGHS: number;
  compulsoryPercentMinGHS: number;
  appliedByPercent: boolean;
} {
  const safeBalance = Number.isFinite(balanceGHS) && balanceGHS > 0 ? balanceGHS : 0;
  const maxAllowedGHS = Math.round(Math.max(0, Math.min(safeBalance, settings.maxWithdrawalGHS)) * 100) / 100;
  const pct =
    Number.isFinite(settings.minWithdrawalPercent) && settings.minWithdrawalPercent > 0
      ? Math.min(100, settings.minWithdrawalPercent)
      : 0;
  const compulsoryPercentMinGHS = pct > 0 ? Math.round(safeBalance * (pct / 100) * 100) / 100 : 0;
  const rawMin = Math.max(settings.minWithdrawalGHS, compulsoryPercentMinGHS);
  const effectiveMinGHS =
    pct > 0 && maxAllowedGHS > 0 && rawMin > maxAllowedGHS
      ? maxAllowedGHS
      : Math.round(rawMin * 100) / 100;
  const appliedByPercent = pct > 0 && compulsoryPercentMinGHS > settings.minWithdrawalGHS;

  return {
    effectiveMinGHS,
    maxAllowedGHS,
    compulsoryPercentMinGHS,
    appliedByPercent,
  };
}

export const EXCESS_WITHDRAWAL_TIERS = [
  { excessPercent: 100, feePercent: 5 },
  { excessPercent: 80, feePercent: 3 },
  { excessPercent: 50, feePercent: 2 },
  { excessPercent: 30, feePercent: 1 },
] as const;

export interface TieredWithdrawalFeeResult {
  feeGHS: number;
  label: string;
  isTiered: boolean;
  tierExcessPercent: number | null;
  tierFeePercent: number | null;
  actualExcessPercent: number;
}

/**
 * Computes MoMo withdrawal fee using the tiered excess-over-minimum rule:
 *   - >= 30% above min withdrawal -> 1% fee (replaces fixed fee)
 *   - >= 50% above min withdrawal -> 2% fee (replaces fixed fee)
 *   - >= 80% above min withdrawal -> 3% fee (replaces fixed fee)
 *   - >= 100% above min withdrawal -> 5% fee (replaces fixed fee)
 *   - < 30% above min withdrawal  -> uses normal configured fee (fixed GHS or %)
 */
export function computeTieredWithdrawalFee(
  amountGHS: number,
  settings: Pick<WithdrawalSettings, "minWithdrawalGHS" | "feeType" | "feePercent" | "feeFixedGHS">
): TieredWithdrawalFeeResult {
  const minGHS = Math.max(0.01, settings.minWithdrawalGHS || 0);
  const actualExcessPercent =
    Number.isFinite(amountGHS) && amountGHS > minGHS
      ? Math.round(((amountGHS - minGHS) / minGHS) * 10000) / 100
      : 0;

  if (Number.isFinite(amountGHS) && amountGHS > 0) {
    for (const tier of EXCESS_WITHDRAWAL_TIERS) {
      if (actualExcessPercent >= tier.excessPercent) {
        const feeGHS = Math.round(amountGHS * (tier.feePercent / 100) * 100) / 100;
        return {
          feeGHS,
          label: `${tier.feePercent}% (exceeds min by ${tier.excessPercent}%+)`,
          isTiered: true,
          tierExcessPercent: tier.excessPercent,
          tierFeePercent: tier.feePercent,
          actualExcessPercent,
        };
      }
    }
  }

  const base = computeWithdrawalFee(amountGHS, settings);
  return {
    ...base,
    isTiered: false,
    tierExcessPercent: null,
    tierFeePercent: null,
    actualExcessPercent,
  };
}

export function computeWithdrawalFee(
  amountGHS: number,
  settings: Pick<WithdrawalSettings, "feeType" | "feePercent" | "feeFixedGHS">
): { feeGHS: number; label: string } {
  if (!Number.isFinite(amountGHS) || amountGHS <= 0) {
    return {
      feeGHS: 0,
      label:
        settings.feeType === "FIXED"
          ? `GHS ${settings.feeFixedGHS.toFixed(2)} flat`
          : `${settings.feePercent}%`,
    };
  }

  if (settings.feeType === "FIXED") {
    const feeGHS = Math.round(Math.max(0, settings.feeFixedGHS) * 100) / 100;
    return {
      feeGHS,
      label: `GHS ${feeGHS.toFixed(2)} flat`,
    };
  }

  const feeGHS = Math.round(amountGHS * (settings.feePercent / 100) * 100) / 100;
  return {
    feeGHS,
    label: `${settings.feePercent}%`,
  };
}

/**
 * Loads unified Wallet & Withdrawal settings from SystemSetting in a single DB query.
 * Applies to both Storefront and Affiliate MoMo withdrawals.
 */
export async function getWithdrawalSettings(): Promise<WithdrawalSettings> {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          "storefront_withdrawal_enabled",
          "storefront_auto_approve_withdrawal",
          "storefront_min_withdrawal",
          "storefront_max_withdrawal",
          "storefront_min_withdrawal_percent",
          "storefront_withdrawal_fee_type",
          "storefront_withdrawal_fee_percent",
          "storefront_withdrawal_fee_fixed",
        ],
      },
    },
    select: { key: true, value: true },
  });

  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));

  const minRaw = parseFloat(map.get("storefront_min_withdrawal") || "");
  const maxRaw = parseFloat(map.get("storefront_max_withdrawal") || "");
  const minPctRaw = parseFloat(map.get("storefront_min_withdrawal_percent") || "");
  const feePercentRaw = parseFloat(map.get("storefront_withdrawal_fee_percent") || "");
  const feeFixedRaw = parseFloat(map.get("storefront_withdrawal_fee_fixed") || "");
  const feeTypeRaw = (map.get("storefront_withdrawal_fee_type") || "").toUpperCase();

  const minWithdrawalGHS =
    Number.isFinite(minRaw) && minRaw > 0 ? minRaw : DEFAULT_MIN_WITHDRAWAL;
  const maxWithdrawalGHS =
    Number.isFinite(maxRaw) && maxRaw >= minWithdrawalGHS
      ? maxRaw
      : Math.max(DEFAULT_MAX_WITHDRAWAL, minWithdrawalGHS);
  const minWithdrawalPercent =
    Number.isFinite(minPctRaw) && minPctRaw >= 0 && minPctRaw <= 100
      ? Math.round(minPctRaw * 100) / 100
      : DEFAULT_MIN_WITHDRAWAL_PERCENT;
  const feeType: WithdrawalFeeType = feeTypeRaw === "FIXED" ? "FIXED" : "PERCENT";
  const feePercent =
    Number.isFinite(feePercentRaw) && feePercentRaw >= 0 && feePercentRaw < 100
      ? Math.round(feePercentRaw * 100) / 100
      : DEFAULT_FEE_PERCENT;
  const feeFixedGHS =
    Number.isFinite(feeFixedRaw) && feeFixedRaw >= 0
      ? Math.round(feeFixedRaw * 100) / 100
      : DEFAULT_FEE_FIXED;

  return {
    enabled: map.get("storefront_withdrawal_enabled") !== "false",
    autoApprove: map.get("storefront_auto_approve_withdrawal") === "true",
    minWithdrawalGHS,
    maxWithdrawalGHS,
    minWithdrawalPercent,
    feeType,
    feePercent,
    feeFixedGHS,
  };
}
