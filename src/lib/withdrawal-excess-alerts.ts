import { prisma } from "@/lib/prisma";
import { getWithdrawalSettings } from "@/lib/withdrawal-settings";

export interface ExcessAlertPayload {
  tier: 30 | 50;
  feePercent: 1 | 2;
  severity: "caution" | "severe";
  title: string;
  message: string;
  balanceGHS: number;
  minWithdrawalGHS: number;
  excessPercent: number;
}

const ALERT_KEY_PREFIX = "withdrawal_excess_alert:";

/**
 * Checks if a user's withdrawable balance (Storefront or Affiliate) has exceeded
 * the minimum MoMo withdrawal by >= 30% or >= 50%.
 *
 * Strictly sends AT MOST TWO in-app alerts ever per user:
 *   1. 30% excess -> amber caution (1% fee) + Notification (WARNING)
 *   2. 50% excess -> red severe caution (2% fee) + Notification (DANGER)
 *
 * Never sends emails or SMS. Never notifies again after those two alerts.
 */
export async function checkAndRecordExcessWithdrawalAlerts(
  userId: string,
  balanceGHS: number,
  source: "Storefront" | "Affiliate"
): Promise<ExcessAlertPayload | null> {
  const wdSettings = await getWithdrawalSettings();
  const minGHS = Math.max(0.01, wdSettings.minWithdrawalGHS);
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

  // Already notified for both thresholds -> never notify again
  if (state.alerted30 && state.alerted50) {
    return null;
  }

  const link = source === "Affiliate" ? "/dashboard/affiliate" : "/dashboard/storefront/wallet";

  if (excessPercent >= 50 && !state.alerted50) {
    const title = "Severe Caution: Withdrawal Exceeds Minimum by 50%";
    const message = `Your ${source.toLowerCase()} withdrawable balance (GHS ${balanceGHS.toFixed(2)}) exceeds the minimum withdrawal (GHS ${minGHS.toFixed(2)}) by ${Math.floor(excessPercent)}%. Withdrawals at 50%+ above the minimum attract a 2% withdrawal fee instead of the fixed fee (80%+ attracts 3%, 100%+ attracts 5%).`;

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

    return {
      tier: 50,
      feePercent: 2,
      severity: "severe",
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
