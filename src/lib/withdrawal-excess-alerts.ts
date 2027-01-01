import { prisma } from "@/lib/prisma";
import { getWithdrawalSettings } from "@/lib/withdrawal-settings";

export interface ExcessAlertPayload {
  tier: 30 | 50 | 80 | 100;
  feePercent: 1 | 2 | 3 | 5;
  severity: "caution" | "severe";
  persistent?: boolean;
  title: string;
  message: string;
  balanceGHS: number;
  minWithdrawalGHS: number;
  excessPercent: number;
}

const ALERT_KEY_PREFIX = "withdrawal_excess_alert:";

function resolveExcessTier(excessPercent: number): { tier: 30 | 50 | 80 | 100; feePercent: 1 | 2 | 3 | 5 } {
  if (excessPercent >= 100) return { tier: 100, feePercent: 5 };
  if (excessPercent >= 80) return { tier: 80, feePercent: 3 };
  if (excessPercent >= 50) return { tier: 50, feePercent: 2 };
  return { tier: 30, feePercent: 1 };
}

/**
 * Checks if a user's withdrawable balance (Storefront or Affiliate) has exceeded
 * the minimum MoMo withdrawal by >= 30% or >= 50%.
 *
 * Strictly creates AT MOST TWO in-app Notification records ever per user:
 *   1. 30% excess -> amber caution (1% fee) + Notification (WARNING)
 *   2. 50% excess -> red severe caution (2%/3%/5% fee) + Notification (DANGER)
 *
 * If the user's balance is still >= 50% above the minimum withdrawal, the red
 * severe caution pop-up remains persistent on every visit (without creating
 * any duplicate notifications, emails, or SMS).
 */
export async function checkAndRecordExcessWithdrawalAlerts(
  userId: string,
  balanceGHS: number,
  source: "Storefront" | "Affiliate"
): Promise<ExcessAlertPayload | null> {
  const wdSettings = await getWithdrawalSettings();
  const rawMin =
    source === "Affiliate" ? wdSettings.affiliateMinWithdrawalGHS : wdSettings.minWithdrawalGHS;
  const minGHS = Math.max(0.01, rawMin);
  if (!Number.isFinite(balanceGHS) || balanceGHS <= minGHS) {
    return null;
  }

  const excessPercent = Math.round(((balanceGHS - minGHS) / minGHS) * 10000) / 100;
  if (excessPercent < 30) {
    return null;
  }

  const key = `${ALERT_KEY_PREFIX}${userId}`;
  const existing = await prisma.systemSetting.findUnique({
    where: { key },
    select: { value: true },
  });

  let state = { alerted30: false, alerted50: false };
  if (existing?.value) {
    try {
      const parsed = JSON.parse(existing.value);
      state = {
        alerted30: Boolean(parsed?.alerted30),
        alerted50: Boolean(parsed?.alerted50),
      };
    } catch {
      state = { alerted30: false, alerted50: false };
    }
  }

  const link = source === "Affiliate" ? "/dashboard/affiliate" : "/dashboard/storefront/wallet";
  const { tier, feePercent } = resolveExcessTier(excessPercent);

  if (excessPercent >= 50) {
    const title = `Severe Caution: Withdrawal Exceeds Minimum by ${tier}%`;
    const message = `Your ${source.toLowerCase()} withdrawable balance (GHS ${balanceGHS.toFixed(2)}) exceeds the minimum withdrawal (GHS ${minGHS.toFixed(2)}) by ${Math.floor(excessPercent)}%. Withdrawals at ${tier}%+ above the minimum attract a ${feePercent}% withdrawal fee instead of the fixed fee.`;

    if (!state.alerted50) {
      await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: JSON.stringify({ alerted30: true, alerted50: true }) },
        update: { value: JSON.stringify({ alerted30: true, alerted50: true }) },
      });

      await prisma.notification.create({
        data: {
          userId,
          type: "DANGER",
          title,
          message,
          link,
          read: false,
        },
      });
    }

    // Persistent red severe caution popup whenever balance meets the 50%+ criteria
    return {
      tier,
      feePercent,
      severity: "severe",
      persistent: true,
      title,
      message,
      balanceGHS,
      minWithdrawalGHS: minGHS,
      excessPercent,
    };
  }

  if (excessPercent >= 30 && !state.alerted30) {
    const title = "Caution: Withdrawal Exceeds Minimum by 30%";
    const message = `Your ${source.toLowerCase()} withdrawable balance (GHS ${balanceGHS.toFixed(2)}) exceeds the minimum withdrawal (GHS ${minGHS.toFixed(2)}) by ${Math.floor(excessPercent)}%. Withdrawals at 30%+ above the minimum attract a 1% withdrawal fee instead of the fixed fee.`;

    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: JSON.stringify({ alerted30: true, alerted50: state.alerted50 }) },
      update: { value: JSON.stringify({ alerted30: true, alerted50: state.alerted50 }) },
    });

    await prisma.notification.create({
      data: {
        userId,
        type: "WARNING",
        title,
        message,
        link,
        read: false,
      },
    });

    return {
      tier: 30,
      feePercent: 1,
      severity: "caution",
      title,
      message,
      balanceGHS,
      minWithdrawalGHS: minGHS,
      excessPercent,
    };
  }

  return null;
}
