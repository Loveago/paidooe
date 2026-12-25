import { prisma } from "@/lib/prisma";
import { dispatchOrdersBatch, shouldAutoDispatch, getProviderRoutingConfig } from "@/lib/provider-apis/router";

export interface BuyNowCartItemRecord {
  phoneNumber: string;
  packageId: string;
  network: string;
  gbAmount: number;
  amount: number;
  name?: string;
}

export interface PendingBuyNowPayload {
  reference: string;
  userId: string;
  items: BuyNowCartItemRecord[];
  subtotalGhs: number;
  feePercent: number;
  feeGhs: number;
  totalWithFeeGhs: number;
  gateway: "paystack" | "moolre";
  createdAt: string;
}

const PREFIX = "pending_buy_now:";

export async function savePendingBuyNowCheckout(payload: PendingBuyNowPayload): Promise<void> {
  const key = `${PREFIX}${payload.reference}`;
  await prisma.systemSetting.upsert({
    where: { key },
    update: { value: JSON.stringify(payload) },
    create: { key, value: JSON.stringify(payload) },
  });
}

export async function getPendingBuyNowCheckout(reference: string): Promise<PendingBuyNowPayload | null> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: `${PREFIX}${reference}` },
    select: { value: true },
  });
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as PendingBuyNowPayload;
  } catch {
    return null;
  }
}

export async function deletePendingBuyNowCheckout(reference: string): Promise<void> {
  await prisma.systemSetting.deleteMany({
    where: { key: `${PREFIX}${reference}` },
  }).catch(() => {});
}

export interface SettleBuyNowResult {
  settled: boolean;
  alreadySettled: boolean;
  reason?: string;
  orders: Array<{
    id: number;
    phoneNumber: string;
    network: string;
    gbAmount: number;
    amount: number;
    status: string;
    externalReference: string | null;
  }>;
  totalAmount: number;
}

export async function settleBuyNowCheckout(input: {
  reference: string;
  paidAmountPesewas: number;
  paidCurrency: string;
  expectedUserId?: string;
  metadataFallback?: Record<string, unknown>;
}): Promise<SettleBuyNowResult> {
  const { reference, paidAmountPesewas, paidCurrency, expectedUserId, metadataFallback } = input;

  if (paidCurrency.toUpperCase() !== "GHS") {
    return {
      settled: false,
      alreadySettled: false,
      reason: `Invalid currency: ${paidCurrency}`,
      orders: [],
      totalAmount: 0,
    };
  }

  // Idempotency check: if orders already exist for this reference, return them
  const existing = await prisma.order.findMany({
    where: {
      externalReference: reference,
      ...(expectedUserId ? { userId: expectedUserId } : {}),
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
  if (existing.length > 0) {
    await deletePendingBuyNowCheckout(reference);
    return {
      settled: true,
      alreadySettled: true,
      orders: existing,
      totalAmount: Math.round(existing.reduce((s, o) => s + Number(o.amount || 0), 0) * 100) / 100,
    };
  }

  // Load saved cart items from DB first (works for Moolre & Paystack even without webhook metadata)
  const pending = await getPendingBuyNowCheckout(reference);
  const userId = pending?.userId || (typeof metadataFallback?.userId === "string" ? metadataFallback.userId : "");
  const items: BuyNowCartItemRecord[] =
    pending?.items && pending.items.length > 0
      ? pending.items
      : Array.isArray(metadataFallback?.items)
      ? (metadataFallback.items as BuyNowCartItemRecord[])
      : [];

  if (!userId || items.length === 0) {
    return {
      settled: false,
      alreadySettled: false,
      reason: "No pending Buy Now cart items found for this reference.",
      orders: [],
      totalAmount: 0,
    };
  }

  if (expectedUserId && userId !== expectedUserId) {
    return {
      settled: false,
      alreadySettled: false,
      reason: "This payment reference does not belong to your account.",
      orders: [],
      totalAmount: 0,
    };
  }

  const paidGhs = Number(paidAmountPesewas || 0) / 100;
  const expectedTotal = Math.round(items.reduce((s, i) => s + Number(i.amount || 0), 0) * 100) / 100;
  if (paidGhs + 0.05 < expectedTotal) {
    return {
      settled: false,
      alreadySettled: false,
      reason: `Paid amount (GHS ${paidGhs.toFixed(2)}) does not match cart total (GHS ${expectedTotal.toFixed(2)}).`,
      orders: [],
      totalAmount: expectedTotal,
    };
  }

  // Create orders atomically only if none exist yet for this reference
  const txResult = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`buy_now_settle:${reference}`}))`;

    const freshExisting = await tx.order.findMany({
      where: { externalReference: reference, source: "PORTAL" },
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
    if (freshExisting.length > 0) {
      return {
        alreadySettled: true,
        orders: freshExisting,
        createdIds: [] as number[],
      };
    }

    const createdOrders: SettleBuyNowResult["orders"] = [];
    const createdIds: number[] = [];

    for (const item of items) {
      const order = await tx.order.create({
        data: {
          userId,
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

    return {
      alreadySettled: false,
      orders: createdOrders,
      createdIds,
    };
  });

  await deletePendingBuyNowCheckout(reference);

  if (txResult.alreadySettled) {
    return {
      settled: true,
      alreadySettled: true,
      orders: txResult.orders,
      totalAmount: Math.round(txResult.orders.reduce((s, o) => s + Number(o.amount || 0), 0) * 100) / 100,
    };
  }

  const { orders: createdOrders, createdIds } = txResult;

  // Trigger auto-dispatch according to routing config (keeps TopUpGH timer/batch rules)
  try {
    const config = await getProviderRoutingConfig();
    if (shouldAutoDispatch(config) && createdIds.length > 0) {
      await dispatchOrdersBatch(createdIds);
    }
  } catch (dispatchErr) {
    console.error("[buy-now/settle] dispatch error:", dispatchErr);
  }

  return {
    settled: true,
    alreadySettled: false,
    orders: createdOrders,
    totalAmount: expectedTotal,
  };
}
