import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import { applyLedgerEntry, ensureWallet, fromPesewas, requireStorefront, toPesewas } from "@/lib/storefront";
import { initializeTransaction } from "@/lib/paystack";
import { isStorefrontSpinEnabled } from "@/lib/free-data";
import {
  getStorefrontSpinPricingConfig,
  SPIN_PRIZE_SIZES,
  type SpinPurchaseItem,
} from "@/lib/storefront-spin";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    const [adminSpinEnabled, pricing, stock, purchases, sfWallet, freshUser] = await Promise.all([
      isStorefrontSpinEnabled(),
      getStorefrontSpinPricingConfig(),
      prisma.storefrontSpinStock.findMany({
        where: { storefrontId: storefront.id },
        orderBy: { gbAmount: "asc" },
      }),
      prisma.storefrontSpinPurchase.findMany({
        where: { storefrontId: storefront.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      ensureWallet(user.id),
      prisma.user.findUnique({ where: { id: user.id }, select: { balance: true } }),
    ]);

    return NextResponse.json({
      adminSpinEnabled,
      pricing,
      stock,
      purchases: purchases.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
      })),
      balances: {
        mainWalletGhs: Math.round((freshUser?.balance ?? 0) * 100) / 100,
        storefrontWalletGhs: fromPesewas(sfWallet.balance),
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const adminSpinEnabled = await isStorefrontSpinEnabled();
    if (!adminSpinEnabled) {
      return apiError(403, "Spin & Win is currently turned off by administration.");
    }
    const storefront = await requireStorefront(user.id);
    if (storefront.status !== "ENABLED") {
      return apiError(403, "Your storefront must be active before purchasing prize stock.");
    }

    const body = await request.json().catch(() => ({}));
    const paymentMethod = String(body?.paymentMethod || "").toUpperCase();
    if (!["MAIN_WALLET", "STOREFRONT_WALLET", "PAYSTACK"].includes(paymentMethod)) {
      return apiError(400, "Select a valid payment method: Main Wallet, Storefront Wallet, or Paystack.");
    }

    const rawItems: Array<{ gbAmount?: number; quantity?: number }> = Array.isArray(body?.items)
      ? body.items
      : [];
    const pricing = await getStorefrontSpinPricingConfig();

    // Server-authoritative pricing & validation (never trust client prices!)
    const qtyBySize = new Map<number, number>();
    for (const row of rawItems) {
      const gb = Math.floor(Number(row?.gbAmount) || 0);
      const qty = Math.floor(Number(row?.quantity) || 0);
      if (qty <= 0) continue;
      if (!SPIN_PRIZE_SIZES.includes(gb as (typeof SPIN_PRIZE_SIZES)[number])) {
        return apiError(400, `Unsupported prize size: ${gb} GB.`);
      }
      const cfg = pricing.unitPrices[gb];
      if (!cfg || !cfg.enabled || cfg.priceGhs <= 0) {
        return apiError(400, `${gb} GB is currently unavailable for Spin & Win pools.`);
      }
      qtyBySize.set(gb, (qtyBySize.get(gb) ?? 0) + qty);
    }

    const items: SpinPurchaseItem[] = Array.from(qtyBySize.entries())
      .map(([gbAmount, quantity]) => ({
        gbAmount,
        quantity: Math.min(500, quantity),
        unitPriceGhs: pricing.unitPrices[gbAmount].priceGhs,
      }))
      .sort((a, b) => a.gbAmount - b.gbAmount);

    if (items.length === 0) {
      return apiError(400, "Enter a quantity for at least one data size.");
    }

    const totalPesewas = items.reduce(
      (sum, it) => sum + toPesewas(it.unitPriceGhs) * it.quantity,
      0
    );
    const totalAmountGhs = fromPesewas(totalPesewas);
    if (totalAmountGhs <= 0) {
      return apiError(400, "Total purchase amount must be greater than zero.");
    }

    const reference = `SPINPOOL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const summaryLabel = items.map((i) => `${i.quantity}×${i.gbAmount}GB`).join(", ");

    // Option 1: Paystack Checkout
    if (paymentMethod === "PAYSTACK") {
      const purchase = await prisma.storefrontSpinPurchase.create({
        data: {
          storefrontId: storefront.id,
          userId: user.id,
          paymentMethod: "PAYSTACK",
          itemsJson: JSON.stringify(items),
          totalAmountGhs,
          status: "PENDING",
          reference,
        },
      });

      const origin =
        request.headers.get("origin") ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://topit9.com";
      const callbackUrl = `${origin.replace(/\/$/, "")}/api/storefront/spin-pool/paystack-callback?purchaseId=${encodeURIComponent(purchase.id)}`;

      const auth = await initializeTransaction({
        email: user.email,
        amountPesewas: totalPesewas,
        reference,
        callbackUrl,
        metadata: {
          type: "STOREFRONT_SPIN_POOL",
          purchaseId: purchase.id,
          storefrontId: storefront.id,
          userId: user.id,
          summary: summaryLabel,
        },
      });

      return NextResponse.json({
        success: true,
        paymentMethod: "PAYSTACK",
        authorizationUrl: auth.authorization_url,
        reference,
      });
    }

    // Option 2: Main Wallet (atomic debit + stock credit)
    if (paymentMethod === "MAIN_WALLET") {
      await prisma.$transaction(async (tx) => {
        const fresh = await tx.user.findUnique({
          where: { id: user.id },
          select: { balance: true },
        });
        if (!fresh || fresh.balance + 0.005 < totalAmountGhs) {
          throw new Error("INSUFFICIENT_MAIN");
        }

        const debited = await tx.user.updateMany({
          where: { id: user.id, balance: { gte: Math.max(0, totalAmountGhs - 0.005) } },
          data: { balance: { decrement: totalAmountGhs } },
        });
        if (debited.count !== 1) {
          throw new Error("INSUFFICIENT_MAIN");
        }

        await tx.walletTransaction.create({
          data: {
            userId: user.id,
            type: "DEBIT",
            amount: totalAmountGhs,
            status: "APPROVED",
            reference,
            note: `Storefront Spin & Win prize pool (${summaryLabel}) — Non-refundable`,
          },
        });

        await tx.storefrontSpinPurchase.create({
          data: {
            storefrontId: storefront.id,
            userId: user.id,
            paymentMethod: "MAIN_WALLET",
            itemsJson: JSON.stringify(items),
            totalAmountGhs,
            status: "COMPLETED",
            reference,
          },
        });

        for (const item of items) {
          await tx.storefrontSpinStock.upsert({
            where: {
              storefrontId_gbAmount: { storefrontId: storefront.id, gbAmount: item.gbAmount },
            },
            create: {
              storefrontId: storefront.id,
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
      });

      return NextResponse.json({
        success: true,
        paymentMethod: "MAIN_WALLET",
        reference,
        message: `Purchased Spin & Win prizes (${summaryLabel}) for GHS ${totalAmountGhs.toFixed(2)} from Main Wallet!`,
      });
    }

    // Option 3: Storefront Wallet (atomic debit + stock credit)
    await prisma.$transaction(async (tx) => {
      const sfWallet = await tx.storefrontWallet.findUnique({
        where: { userId: user.id },
        select: { id: true, balance: true },
      });
      if (!sfWallet || sfWallet.balance < totalPesewas) {
        throw new Error("INSUFFICIENT_STOREFRONT");
      }

      await applyLedgerEntry(tx, sfWallet.id, {
        type: "ADJUSTMENT",
        amount: -totalPesewas,
        reference,
        description: `Spin & Win prize pool (${summaryLabel}) — Non-refundable`,
      });

      await tx.storefrontSpinPurchase.create({
        data: {
          storefrontId: storefront.id,
          userId: user.id,
          paymentMethod: "STOREFRONT_WALLET",
          itemsJson: JSON.stringify(items),
          totalAmountGhs,
          status: "COMPLETED",
          reference,
        },
      });

      for (const item of items) {
        await tx.storefrontSpinStock.upsert({
          where: {
            storefrontId_gbAmount: { storefrontId: storefront.id, gbAmount: item.gbAmount },
          },
          create: {
            storefrontId: storefront.id,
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
    });

    // Ensure unused import check stays quiet
    void applyLedgerEntry;

    return NextResponse.json({
      success: true,
      paymentMethod: "STOREFRONT_WALLET",
      reference,
      message: `Purchased Spin & Win prizes (${summaryLabel}) for GHS ${totalAmountGhs.toFixed(2)} from Storefront Wallet!`,
    });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "INSUFFICIENT_MAIN") {
        return apiError(400, "Insufficient Main Wallet balance for this prize pool.");
      }
      if (err.message === "INSUFFICIENT_STOREFRONT") {
        return apiError(400, "Insufficient Storefront Wallet balance for this prize pool.");
      }
    }
    return handleRouteError(err);
  }
}
