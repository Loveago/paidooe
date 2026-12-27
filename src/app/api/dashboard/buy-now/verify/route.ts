import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { verifyGatewayTransaction } from "@/lib/payment-gateway";
import { settleBuyNowCheckout } from "@/lib/buy-now";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const reference = (req.nextUrl.searchParams.get("reference") || "").trim();

    if (!reference) {
      return apiError(400, "Missing payment reference.");
    }

    // Idempotency check: if orders already exist for this exact reference, return them without duplicating
    const existingOrders = await prisma.order.findMany({
      where: { externalReference: reference, userId: user.id },
      select: {
        id: true,
        phoneNumber: true,
        network: true,
        gbAmount: true,
        amount: true,
        status: true,
        externalReference: true,
      },
    });

    if (existingOrders.length > 0) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        reference,
        count: existingOrders.length,
        totalAmount: Math.round(existingOrders.reduce((s, o) => s + Number(o.amount || 0), 0) * 100) / 100,
        orders: existingOrders,
      });
    }

    const tx = await verifyGatewayTransaction(reference);
    if (tx.status !== "success") {
      return apiError(400, `Payment not completed (status: ${tx.status}).`);
    }

    const settled = await settleBuyNowCheckout({
      reference,
      paidAmountPesewas: tx.amount,
      paidCurrency: tx.currency,
      expectedUserId: user.id,
      metadataFallback: tx.metadata,
    });

    if (!settled.settled) {
      return apiError(400, settled.reason || "Could not verify Buy Now cart payment.");
    }

    return NextResponse.json({
      success: true,
      alreadyVerified: settled.alreadySettled,
      reference,
      count: settled.orders.length,
      totalAmount: settled.totalAmount,
      orders: settled.orders,
      orderCancelled: Boolean(settled.debtRecovered),
      debtRecovered: settled.debtRecovered ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
