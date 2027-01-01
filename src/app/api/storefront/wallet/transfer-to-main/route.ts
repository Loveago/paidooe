import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import { ensureWallet, fromPesewas, requireActiveStorefront, toPesewas } from "@/lib/storefront";
import { recordAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const transferSchema = z.object({
  amount: z.number().finite().positive("Enter an amount greater than 0"),
});

/**
 * Instant, zero-fee atomic transfer from the user's Storefront payout balance
 * into their main wallet balance (User.balance).
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    if (storefront.status !== "ENABLED") {
      return apiError(403, "Your storefront must be enabled to transfer funds.");
    }

    const body = await request.json().catch(() => ({}));
    const rawAmount = Number(body?.amount);
    const { amount } = transferSchema.parse({ amount: rawAmount });

    const amountPesewas = toPesewas(amount);
    if (amountPesewas < 1) {
      return apiError(400, "Minimum transfer amount is GHS 0.01.");
    }
    const amountGHS = fromPesewas(amountPesewas);
    const wallet = await ensureWallet(user.id);
    const ref = `TRF-SF-MAIN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const result = await prisma.$transaction(async (tx) => {
      // 0. Block transfers while a MoMo withdrawal is PENDING (prevents double-spend race)
      const pendingWithdrawal = await tx.storefrontWithdrawal.findFirst({
        where: { userId: user.id, status: "PENDING" },
        select: { id: true, seq: true, amount: true },
      });
      if (pendingWithdrawal) {
        throw new Error("PENDING_WITHDRAWAL_LOCKED");
      }

      // 1. Atomic decrement of storefront balance (prevents race/double-spend)
      const dec = await tx.storefrontWallet.updateMany({
        where: { id: wallet.id, balance: { gte: amountPesewas } },
        data: { balance: { decrement: amountPesewas } },
      });
      if (dec.count === 0) {
        throw new Error("INSUFFICIENT_STOREFRONT_BALANCE");
      }

      const updatedSfWallet = await tx.storefrontWallet.findUnique({
        where: { id: wallet.id },
        select: { balance: true, pendingBalance: true },
      });
      const balanceAfter = updatedSfWallet?.balance ?? 0;
      const balanceBefore = balanceAfter + amountPesewas;

      await tx.storefrontWalletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "WITHDRAWAL",
          amount: -amountPesewas,
          balanceBefore,
          balanceAfter,
          pendingBefore: updatedSfWallet?.pendingBalance ?? 0,
          pendingAfter: updatedSfWallet?.pendingBalance ?? 0,
          reference: ref,
          description: `Transferred GHS ${amountGHS.toFixed(2)} to main wallet balance`,
        },
      });

      // 2. Credit main wallet balance atomically
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: { balance: { increment: amountGHS } },
        select: { balance: true },
      });

      await tx.walletTransaction.create({
        data: {
          userId: user.id,
          type: "CREDIT",
          amount: amountGHS,
          status: "APPROVED",
          reference: ref,
          note: `Transfer from storefront payout balance (${ref})`,
        },
      });

      return {
        storefrontBalancePesewas: balanceAfter,
        mainBalanceGHS: updatedUser.balance,
      };
    });

    await recordAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "storefront.transfer_to_main_wallet",
      target: `storefront_wallet:${wallet.id}`,
      newValue: JSON.stringify({
        reference: ref,
        amountGHS,
        amountPesewas,
        mainBalanceGHS: result.mainBalanceGHS,
      }),
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      reference: ref,
      transferredGHS: amountGHS,
      storefrontBalancePesewas: result.storefrontBalancePesewas,
      mainBalanceGHS: result.mainBalanceGHS,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "PENDING_WITHDRAWAL_LOCKED") {
      return apiError(
        409,
        "Transfers are locked while you have a pending MoMo withdrawal awaiting review."
      );
    }
    if (err instanceof Error && err.message === "INSUFFICIENT_STOREFRONT_BALANCE") {
      return apiError(400, "Insufficient storefront balance for this transfer.");
    }
    return handleRouteError(err);
  }
}
