import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { storefrontWithdrawalSchema, storefrontWithdrawalReviewSchema } from "@/lib/validation";
import {
  requireStorefront,
  ensureWallet,
  nextStorefrontSeq,
  toPesewas,
  fromPesewas,
  approveWithdrawal,
  rejectWithdrawal,
} from "@/lib/storefront";
import {
  getWithdrawalSettings,
  computeTieredWithdrawalFee,
  computeEffectiveMinWithdrawal,
} from "@/lib/withdrawal-settings";

const activeWithdrawalUsers = new Set<string>();

/** Owner: request a MoMo withdrawal (min GHS 50, from available balance only). */
export async function POST(request: NextRequest) {
  let lockUserId: string | null = null;
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    if (storefront.status !== "ENABLED") return apiError(403, "Storefront is not active");
    
    // Load unified Wallet & Withdrawal settings (percent fee, min, max, enabled, auto-approve)
    const wdSettings = await getWithdrawalSettings();
    if (!wdSettings.enabled) {
      return apiError(400, "Withdrawals are currently disabled by the administrator.");
    }

    // Check user concurrency lock to prevent double clicks / parallel submissions
    if (activeWithdrawalUsers.has(user.id)) {
      return apiError(409, "Withdrawal is already in progress. Please wait a moment.");
    }
    activeWithdrawalUsers.add(user.id);
    lockUserId = user.id;

    // Fast check if user already has a pending withdrawal
    const existingPending = await prisma.storefrontWithdrawal.findFirst({
      where: { userId: user.id, status: "PENDING" },
    });
    if (existingPending) {
      return apiError(
        409,
        "Withdrawals are locked: you already have a pending withdrawal awaiting review. To prevent double withdrawals, please wait until it is processed."
      );
    }

    const input = storefrontWithdrawalSchema.parse(await request.json());

    const wallet = await ensureWallet(user.id);

    const balanceGHS = fromPesewas(wallet.balance);
    const bounds = computeEffectiveMinWithdrawal(balanceGHS, wdSettings, user.id);
    const dynamicMinWithdrawalP = toPesewas(bounds.effectiveMinGHS);
    const dynamicMaxWithdrawalP = toPesewas(wdSettings.maxWithdrawalGHS);

    const amount = toPesewas(input.amount);
    
    if (amount < dynamicMinWithdrawalP) {
      return apiError(
        400,
        bounds.appliedByPercent
          ? `Minimum MoMo withdrawal is GHS ${bounds.effectiveMinGHS.toFixed(2)} (${wdSettings.minWithdrawalPercent}% of your GHS ${balanceGHS.toFixed(2)} available balance).`
          : `Minimum withdrawal is GHS ${fromPesewas(dynamicMinWithdrawalP).toFixed(2)}`
      );
    }
    if (amount > dynamicMaxWithdrawalP) {
      return apiError(400, `Maximum withdrawal is GHS ${fromPesewas(dynamicMaxWithdrawalP).toFixed(2)}`);
    }

    // Apply tiered excess percentage fee (30%->1%, 50%->2%, 80%->3%, 100%->5%)
    // when exceeding minWithdrawalGHS; otherwise falls back to configured fixed/% fee.
    const feeInfo = computeTieredWithdrawalFee(fromPesewas(amount), wdSettings, balanceGHS);
    const feeP = toPesewas(feeInfo.feeGHS);

    if (amount <= feeP) {
      return apiError(400, `Withdrawal amount must be greater than the GHS ${fromPesewas(feeP).toFixed(2)} fee (${feeInfo.label})`);
    }

    // We debit the full requested amount from the wallet, payout will be net of fee
    const totalDebitP = amount;
    const payoutAmountP = amount - feeP;

    if (wallet.balance < totalDebitP) {
      return apiError(400, "Amount exceeds your available balance");
    }

    // Execute atomic creation and lock check inside a database transaction
    const withdrawal = await prisma.$transaction(async (tx) => {
      // Double check inside transaction to prevent race conditions
      const pendingInTx = await tx.storefrontWithdrawal.findFirst({
        where: { userId: user.id, status: "PENDING" },
      });
      if (pendingInTx) {
        throw new Error("PENDING_WITHDRAWAL_LOCKED");
      }

      const freshWallet = await tx.storefrontWallet.findUnique({
        where: { userId: user.id },
      });
      if (!freshWallet || freshWallet.balance < totalDebitP) {
        throw new Error("INSUFFICIENT_BALANCE");
      }

      const seq = await nextStorefrontSeq(tx, "storefrontWithdrawal");
      return tx.storefrontWithdrawal.create({
        data: {
          seq,
          userId: user.id,
          amount: totalDebitP, // Amount debited from wallet
          fee: feeP, // Percentage fee
          netAmount: payoutAmountP, // Net payout to user
          network: input.network,
          momoNumber: input.momoNumber,
          accountName: input.accountName,
          status: "PENDING",
          note: `Withdrawal request of GHS ${fromPesewas(amount).toFixed(2)} (Fee ${feeInfo.label}: GHS ${fromPesewas(feeP).toFixed(2)}, Net Payout: GHS ${fromPesewas(payoutAmountP).toFixed(2)})`,
          adminNote: `Net payout to send: GHS ${fromPesewas(payoutAmountP).toFixed(2)} (Fee ${feeInfo.label}: GHS ${fromPesewas(feeP).toFixed(2)})`,
        },
      });
    });

    if (wdSettings.autoApprove) {
      await approveWithdrawal(withdrawal.id, withdrawal.adminNote || "Auto-approved", "SYSTEM");
      withdrawal.status = "APPROVED";
    }

    return NextResponse.json({ withdrawal });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "PENDING_WITHDRAWAL_LOCKED") {
        return apiError(
          409,
          "Withdrawals are locked: you already have a pending withdrawal awaiting review. To prevent double withdrawals, please wait until it is processed."
        );
      }
      if (err.message === "INSUFFICIENT_BALANCE") {
        return apiError(400, "Amount exceeds your available balance");
      }
    }
    return handleRouteError(err);
  } finally {
    if (lockUserId) {
      activeWithdrawalUsers.delete(lockUserId);
    }
  }
}

/** Admin: approve (debits wallet atomically) or reject a withdrawal. */
export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const input = storefrontWithdrawalReviewSchema.parse(body);
    const { id } = body as { id?: string };
    if (!id) return apiError(400, "Withdrawal id is required");

    const withdrawal =
      input.action === "APPROVE"
        ? await approveWithdrawal(id, input.adminNote || undefined, admin.email || admin.id)
        : await rejectWithdrawal(id, input.adminNote || undefined, admin.email || admin.id);

    return NextResponse.json({ withdrawal });
  } catch (err) {
    return handleRouteError(err);
  }
}
