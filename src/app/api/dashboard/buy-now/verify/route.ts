import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { verifyGatewayTransaction } from "@/lib/payment-gateway";
import { dispatchOrdersBatch, shouldAutoDispatch, getProviderRoutingConfig } from "@/lib/provider-apis/router";

interface StoredCartItem {
  phoneNumber: string;
  packageId: string;
  network: string;
  gbAmount: number;
  amount: number;
  name?: string;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const reference = (req.nextUrl.searchParams.get("reference") || "").trim();

    if (!reference) {
      return apiError(400, "Missing Paystack reference.");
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
        totalAmount: existingOrders.reduce((s, o) => s + Number(o.amount || 0), 0),
        orders: existingOrders,
      });
    }

    const tx = await verifyGatewayTransaction(reference);
    if (tx.status !== "success") {
      return apiError(400, `Payment not completed (status: ${tx.status}).`);
    }

    const metadata = (tx as any)?.metadata || {};
    if (metadata.type !== "BUY_NOW_CART" || metadata.userId !== user.id) {
      return apiError(403, "This payment reference does not belong to your Buy Now cart.");
    }

    const items: StoredCartItem[] = Array.isArray(metadata.items) ? metadata.items : [];
    if (items.length === 0) {
      return apiError(400, "No cart items found in payment metadata.");
    }

    const paidGhs = Number(tx.amount || 0) / 100;
    const expectedTotal = Math.round(items.reduce((s, i) => s + Number(i.amount || 0), 0) * 100) / 100;
    if (paidGhs + 0.05 < expectedTotal) {
      return apiError(400, "Paid amount does not match cart total.");
    }

    // Create all orders with the EXACT same externalReference = Paystack reference
    const createdIds: number[] = [];
    const createdOrders: Array<{
      id: number;
      phoneNumber: string;
      network: string;
      gbAmount: number;
      amount: number;
      status: string;
      externalReference: string | null;
    }> = [];

    for (const item of items) {
      const order = await prisma.order.create({
        data: {
          userId: user.id,
          packageId: item.packageId,
          phoneNumber: item.phoneNumber,
          network: item.network,
          gbAmount: Number(item.gbAmount),
          amount: Number(item.amount),
          status: "PENDING",
          externalReference: reference,
          source: "PORTAL",
        },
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
      createdIds.push(order.id);
      createdOrders.push(order);
    }

    // Trigger auto-dispatch according to routing config (keeps TopUpGH 50-order/timer rules!)
    try {
      const config = await getProviderRoutingConfig();
      if (shouldAutoDispatch(config) && createdIds.length > 0) {
        await dispatchOrdersBatch(createdIds);
      }
    } catch (dispatchErr) {
      console.error("[buy-now/verify] dispatch error:", dispatchErr);
    }

    return NextResponse.json({
      success: true,
      alreadyVerified: false,
      reference,
      count: createdOrders.length,
      totalAmount: expectedTotal,
      orders: createdOrders,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
