import { prisma } from "@/lib/prisma";

export interface WithdrawalSettings {
  enabled: boolean;
  autoApprove: boolean;
  minWithdrawalGHS: number;
  maxWithdrawalGHS: number;
  feePercent: number;
}

const DEFAULT_MIN_WITHDRAWAL = 50;
const DEFAULT_MAX_WITHDRAWAL = 10000;
const DEFAULT_FEE_PERCENT = 0;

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
          "storefront_withdrawal_fee_percent",
        ],
      },
    },
    select: { key: true, value: true },
  });

  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));

  const minRaw = parseFloat(map.get("storefront_min_withdrawal") || "");
  const maxRaw = parseFloat(map.get("storefront_max_withdrawal") || "");
  const feeRaw = parseFloat(map.get("storefront_withdrawal_fee_percent") || "");

  const minWithdrawalGHS =
    Number.isFinite(minRaw) && minRaw > 0 ? minRaw : DEFAULT_MIN_WITHDRAWAL;
  const maxWithdrawalGHS =
    Number.isFinite(maxRaw) && maxRaw >= minWithdrawalGHS
      ? maxRaw
      : Math.max(DEFAULT_MAX_WITHDRAWAL, minWithdrawalGHS);
  const feePercent =
    Number.isFinite(feeRaw) && feeRaw >= 0 && feeRaw < 100
      ? Math.round(feeRaw * 100) / 100
      : DEFAULT_FEE_PERCENT;

  return {
    enabled: map.get("storefront_withdrawal_enabled") !== "false",
    autoApprove: map.get("storefront_auto_approve_withdrawal") === "true",
    minWithdrawalGHS,
    maxWithdrawalGHS,
    feePercent,
  };
}
