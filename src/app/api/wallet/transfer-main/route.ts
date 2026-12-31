import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { createAndSendMomoOtp, verifyMomoOtp, normalizeMomoPhone } from "@/lib/saved-momo";
import { applyLedgerEntry, toPesewas } from "@/lib/storefront";

export const MAIN_WALLET_TRANSFER_KEY = "main_wallet_transfer_enabled";
export const MAIN_WALLET_TRANSFER_USERS_KEY = "main_wallet_transfer_user_ids";

async function canUserTransferMainWallet(userId: string): Promise<boolean> {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: { in: [MAIN_WALLET_TRANSFER_KEY, MAIN_WALLET_TRANSFER_USERS_KEY] },
    },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  if (map.get(MAIN_WALLET_TRANSFER_KEY) === "true") return true;
  const rawIds = map.get(MAIN_WALLET_TRANSFER_USERS_KEY);
  if (!rawIds) return false;
  try {
    const parsed = JSON.parse(rawIds);
    return Array.isArray(parsed) && parsed.includes(userId);
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const user = await requireUser();
    const [enabled, freshUser, storefront] = await Promise.all([
      canUserTransferMainWallet(user.id),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { balance: true },
      }),
      prisma.storefront.findUnique({
        where: { userId: user.id },
        select: { id: true, name: true, slug: true, status: true },
      }),
    ]);

    return NextResponse.json({
      enabled,
      balanceGHS: Math.max(0, Math.round((freshUser?.balance ?? 0) * 100) / 100),
      hasStorefront: Boolean(storefront),
      storefrontName: storefront?.name ?? null,
      storefrontSlug: storefront?.slug ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const enabled = await canUserTransferMainWallet(user.id);
    if (!enabled) {
      return apiError(403, "Main wallet transfer is currently disabled by the administrator.");
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "");

    // Branch A: User WITH a storefront -> transfer full main wallet balance to StorefrontWallet
    if (action === "transfer_to_store") {
      const result = await prisma.$transaction(async (tx) => {
        const fresh = await tx.user.findUnique({
          where: { id: user.id },
          select: { id: true, balance: true },
        });
        const fullAmount = Math.round((fresh?.balance ?? 0) * 100) / 100;
        if (!fresh || fullAmount <= 0) {
          throw new Error("NO_BALANCE");
        }

        const storefront = await tx.storefront.findUnique({
          where: { userId: user.id },
          select: { id: true, name: true },
        });
        if (!storefront) {
          throw new Error("NO_STOREFRONT");
        }

        // Atomic guard against double-spend / concurrent requests
        const debited = await tx.user.updateMany({
          where: {
            id: user.id,
            balance: { gte: fullAmount - 0.005, lte: fullAmount + 0.005 },
          },
          data: { balance: 0 },
        });
        if (debited.count !== 1) {
          throw new Error("RACE_CONDITION");
        }

        let sfWallet = await tx.storefrontWallet.findUnique({
          where: { userId: user.id },
          select: { id: true },
        });
        if (!sfWallet) {
          sfWallet = await tx.storefrontWallet.create({
            data: { userId: user.id, balance: 0, pendingBalance: 0 },
            select: { id: true },
          });
        }

        const reference = `MW-STF-${Date.now().toString(36).toUpperCase()}`;

        await applyLedgerEntry(tx, sfWallet.id, {
          type: "ADJUSTMENT",
          amount: toPesewas(fullAmount),
          reference,
          description: `Main wallet transfer (full balance GHS ${fullAmount.toFixed(2)}) — ready for MoMo withdrawal`,
        });

        await tx.walletTransaction.create({
          data: {
            userId: user.id,
            type: "DEBIT",
            amount: fullAmount,
            status: "APPROVED",
            reference,
            note: `Transferred full main wallet balance to Storefront Wallet (${storefront.name})`,
          },
        });

        return { amount: fullAmount, reference, storefrontName: storefront.name };
      });

      return NextResponse.json({
        success: true,
        mode: "storefront",
        ...result,
        message: `GHS ${result.amount.toFixed(2)} transferred to your Storefront Wallet. You can now withdraw via MoMo.`,
      });
    }

    // Branch B1: User WITHOUT a storefront -> send SMS OTP to their MoMo number
    if (action === "send_otp") {
      const momoNumber = normalizeMomoPhone(String(body?.momoNumber || ""));
      if (!/^0\d{9}$/.test(momoNumber)) {
        return apiError(400, "Enter a valid 10-digit Ghana Mobile Money number (e.g. 0241234567).");
      }

      const fresh = await prisma.user.findUnique({
        where: { id: user.id },
        select: { balance: true },
      });
      if (!fresh || fresh.balance <= 0) {
        return apiError(400, "You have no main wallet balance available to transfer.");
      }

      const res = await createAndSendMomoOtp(user.id, momoNumber);
      if (!res.success) {
        return apiError(400, res.error || "Failed to send OTP code.");
      }

      return NextResponse.json({
        success: true,
        message: `A 6-digit verification code was sent to ${momoNumber}.`,
      });
    }

    // Branch B2: User WITHOUT a storefront -> verify OTP and submit payout request to Admin
    if (action === "submit_momo") {
      const network = String(body?.network || "").trim().toUpperCase();
      const momoNumber = normalizeMomoPhone(String(body?.momoNumber || ""));
      const accountName = String(body?.accountName || "").trim().slice(0, 100);
      const otp = String(body?.otp || "").trim();

      if (!["MTN", "TELECEL", "AIRTELTIGO"].includes(network)) {
        return apiError(400, "Select a valid Mobile Money network (MTN, TELECEL, or AIRTELTIGO).");
      }
      if (!/^0\d{9}$/.test(momoNumber)) {
        return apiError(400, "Enter a valid 10-digit Ghana Mobile Money number.");
      }
      if (!accountName) {
        return apiError(400, "Enter the account name registered to the MoMo number.");
      }

      const check = await verifyMomoOtp(user.id, momoNumber, otp);
      if (!check.valid) {
        return apiError(400, check.error || "Invalid OTP code.");
      }

      const result = await prisma.$transaction(async (tx) => {
        const fresh = await tx.user.findUnique({
          where: { id: user.id },
          select: { id: true, balance: true, name: true, email: true },
        });
        const fullAmount = Math.round((fresh?.balance ?? 0) * 100) / 100;
        if (!fresh || fullAmount <= 0) {
          throw new Error("NO_BALANCE");
        }

        const debited = await tx.user.updateMany({
          where: {
            id: user.id,
            balance: { gte: fullAmount - 0.005, lte: fullAmount + 0.005 },
          },
          data: { balance: 0 },
        });
        if (debited.count !== 1) {
          throw new Error("RACE_CONDITION");
        }

        const reference = `MW-MOMO-${Date.now().toString(36).toUpperCase()}`;

        await tx.walletTransaction.create({
          data: {
            userId: user.id,
            type: "DEBIT",
            amount: fullAmount,
            status: "PENDING",
            reference,
            note: `Main wallet MoMo payout request · ${network} ${momoNumber} (${accountName}) · OTP Verified`,
          },
        });

        await tx.notification.create({
          data: {
            userId: user.id,
            type: "INFO",
            title: "Main Wallet Payout Requested",
            message: `Your OTP-verified payout request for GHS ${fullAmount.toFixed(2)} to ${network} ${momoNumber} (${accountName}) has been sent to the admin. Ref: ${reference}.`,
            link: "/dashboard/transactions",
            read: false,
          },
        });

        return { amount: fullAmount, reference };
      });

      return NextResponse.json({
        success: true,
        mode: "momo",
        ...result,
        message: `Payout request for GHS ${result.amount.toFixed(2)} submitted! Admin will send it to ${network} ${momoNumber}.`,
      });
    }

    return apiError(400, "Unknown action.");
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NO_BALANCE") {
        return apiError(400, "No main wallet balance available to transfer.");
      }
      if (err.message === "NO_STOREFRONT") {
        return apiError(400, "No storefront found on your account.");
      }
      if (err.message === "RACE_CONDITION") {
        return apiError(409, "Your balance changed while processing. Please try again.");
      }
    }
    return handleRouteError(err);
  }
}
