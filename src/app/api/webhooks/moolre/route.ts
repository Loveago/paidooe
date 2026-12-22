import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { verifyMoolreWebhookSignature, verifyMoolreTransaction } from "@/lib/moolre";
import { settlePaystackTopup, getPaystackFeePercentAsync, PAYSTACK_CURRENCY } from "@/lib/paystack";
import { isStorefrontReference, verifyAndSettleStorefrontOrder } from "@/lib/storefront";
import { settleStorefrontAfaRegistration } from "@/lib/afa";
import { settleBuyNowCheckout } from "@/lib/buy-now";

/**
 * Moolre webhook / payment callback endpoint.
 * Always verifies transaction status server-side via Moolre API before settling.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-moolre-signature");

  const sigCheck = await verifyMoolreWebhookSignature(rawBody, signature);
  if (!sigCheck.valid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: {
    event?: string;
    status?: number;
    data?: {
      externalref?: string;
      txstatus?: number;
      amount?: string | number;
      currency?: string;
      payernetwork?: string;
      metadata?: Record<string, unknown>;
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const reference = payload?.data?.externalref?.trim();
  if (!reference) {
    return NextResponse.json({ received: true, note: "missing externalref" });
  }

  try {
    const verification = await verifyMoolreTransaction(reference);
    if (verification.status !== "success" || verification.currency !== PAYSTACK_CURRENCY) {
      return NextResponse.json({ received: true, status: verification.status });
    }

    // Buy Now cart checkout (BUY-...)
    if (reference.startsWith("BUY-")) {
      const buyNowResult = await settleBuyNowCheckout({
        reference,
        paidAmountPesewas: verification.amount,
        paidCurrency: verification.currency,
        metadataFallback: payload?.data?.metadata,
      });
      await recordAudit({
        actorLabel: "moolre-webhook",
        action: "buy_now.moolre_settled",
        target: `buy-now:${reference}`,
        newValue: JSON.stringify({
          reference,
          settled: buyNowResult.settled,
          alreadySettled: buyNowResult.alreadySettled,
          orderCount: buyNowResult.orders.length,
          reason: buyNowResult.reason,
        }),
      });
      return NextResponse.json({
        received: true,
        settled: buyNowResult.settled,
        count: buyNowResult.orders.length,
        reason: buyNowResult.reason,
      });
    }

    // Storefront AFA registration
    if (reference.startsWith("AFA-")) {
      const afaResult = await settleStorefrontAfaRegistration(reference);
      await recordAudit({
        actorLabel: "moolre-webhook",
        action: "storefront.afa_settled",
        target: `afa-registration:${reference}`,
        newValue: JSON.stringify({ reference, settled: afaResult.settled }),
      });
      return NextResponse.json({ received: true, settled: afaResult.settled });
    }

    // Storefront order
    let isStorefront = isStorefrontReference(reference);
    if (!isStorefront) {
      const sfRow = await prisma.storefrontOrder.findUnique({
        where: { paymentReference: reference },
        select: { id: true },
      });
      if (sfRow) isStorefront = true;
    }
    if (isStorefront) {
      const result = await verifyAndSettleStorefrontOrder(reference);
      await recordAudit({
        actorLabel: "moolre-webhook",
        action: "storefront.moolre_settled",
        target: `storefront-order:${reference}`,
        newValue: JSON.stringify({ reference, settled: result.settled, reason: result.reason }),
      });
      return NextResponse.json({ received: true, settled: result.settled });
    }

    // Signup registration fee
    if (reference.startsWith("REG-")) {
      const tx = await prisma.walletTransaction.findFirst({
        where: { reference, type: "SIGNUP_FEE" },
        include: { user: true },
      });
      if (tx && tx.user && !(tx.status === "APPROVED" && tx.user.status === "ACTIVE")) {
        await prisma.$transaction(async (prismaTx) => {
          await prismaTx.user.update({
            where: { id: tx.user.id },
            data: { status: "ACTIVE" },
          });
          await prismaTx.walletTransaction.update({
            where: { id: tx.id },
            data: {
              status: "APPROVED",
              note: `${tx.note || "Signup registration fee"} — Verified via Moolre webhook`,
            },
          });
        });
        await recordAudit({
          userId: tx.user.id,
          actorLabel: "moolre-webhook",
          action: "auth.register_fee_settled",
          target: `user:${tx.user.id}`,
          newValue: JSON.stringify({ reference, amount: tx.amount }),
        });
      }
      return NextResponse.json({ received: true, activated: true });
    }

    // Wallet top-up
    const tx = await prisma.walletTransaction.findFirst({ where: { reference } });
    if (!tx || tx.type !== "TOPUP") {
      return NextResponse.json({ received: true, note: "unknown reference" });
    }
    if (tx.status === "APPROVED") {
      return NextResponse.json({ received: true, note: "already settled" });
    }
    if (tx.status !== "PENDING") {
      return NextResponse.json({ received: true, note: `unhandled status ${tx.status}` });
    }

    const feePercent = await getPaystackFeePercentAsync();
    const depositPesewas = Math.round(tx.amount * 100);
    const dynamicTotal = depositPesewas + Math.round(depositPesewas * (feePercent / 100));
    const legacyTotal = depositPesewas + Math.round(depositPesewas * 0.02);

    const amountOk =
      Math.abs(verification.amount - dynamicTotal) <= 2 ||
      Math.abs(verification.amount - legacyTotal) <= 2 ||
      verification.amount === depositPesewas;

    if (!amountOk) {
      await recordAudit({
        userId: tx.userId,
        actorLabel: "moolre-webhook",
        action: "billing.moolre_mismatch",
        target: `transaction:${tx.id}`,
        newValue: JSON.stringify({ reference, got: verification.amount, expected: dynamicTotal }),
      });
      return NextResponse.json({ received: true, note: "amount mismatch" });
    }

    const result = await settlePaystackTopup(tx.id, reference, verification.channel || "Moolre");
    await recordAudit({
      userId: tx.userId,
      actorLabel: "moolre-webhook",
      action: "billing.moolre_settled",
      target: `transaction:${tx.id}`,
      newValue: JSON.stringify({ amount: tx.amount, reference, credited: result.ok }),
    });

    return NextResponse.json({ received: true, credited: result.ok });
  } catch (err) {
    console.error("Moolre webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
