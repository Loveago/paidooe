import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import { finalizeSpinPoolPurchase } from "@/lib/storefront-spin";
import { toPesewas } from "@/lib/storefront";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const reference = (url.searchParams.get("reference") || url.searchParams.get("trxref") || "").trim();
  const purchaseId = (url.searchParams.get("purchaseId") || "").trim();
  const redirectBase = `${url.origin}/dashboard/storefront/notifications`;

  try {
    if (!reference && !purchaseId) {
      return NextResponse.redirect(`${redirectBase}?spinPool=failed`);
    }

    const purchase = purchaseId
      ? await prisma.storefrontSpinPurchase.findUnique({ where: { id: purchaseId } })
      : await prisma.storefrontSpinPurchase.findUnique({ where: { reference } });

    if (!purchase) {
      return NextResponse.redirect(`${redirectBase}?spinPool=failed`);
    }

    if (purchase.status === "COMPLETED") {
      return NextResponse.redirect(`${redirectBase}?spinPool=paid`);
    }

    const verifyRef = reference || purchase.reference;
    const verified = await verifyTransaction(verifyRef);
    const expectedPesewas = toPesewas(purchase.totalAmountGhs);

    if (
      verified.status !== "success" ||
      verified.amount < expectedPesewas
    ) {
      await prisma.storefrontSpinPurchase.updateMany({
        where: { id: purchase.id, status: "PENDING" },
        data: { status: "FAILED" },
      });
      return NextResponse.redirect(`${redirectBase}?spinPool=failed`);
    }

    await finalizeSpinPoolPurchase(purchase.id);
    return NextResponse.redirect(`${redirectBase}?spinPool=paid`);
  } catch (err) {
    console.error("[SpinPool Paystack Callback]", err);
    return NextResponse.redirect(`${redirectBase}?spinPool=failed`);
  }
}
