import { prisma } from "@/lib/prisma";
import { dispatchOrdersBatch, shouldAutoDispatch, getProviderRoutingConfig } from "@/lib/provider-apis/router";
import { recordAudit } from "@/lib/audit";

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

export interface DebtRecoverySummary {
  paidAmountGHS: number;
  sfAppliedGHS: number;
  mainAppliedGHS: number;
  totalDebtRecoveredGHS: number;
  surplusCreditedGHS: number;
  remainingDebtGHS: number;
  message: string;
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
  debtRecovered?: DebtRecoverySummary;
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
        debtRecovered: undefined as DebtRecoverySummary | undefined,
      };
    }

    // Check if debt recovery already executed for this exact payment reference (idempotency)
    const sfDebtRef = `DEBT-REC-SF-${reference}`;
    const mainDebtRef = `DEBT-REC-MAIN-${reference}`;
    const surplusRef = `DEBT-SURPLUS-${reference}`;

    const [prevSfDebtTx, prevMainDebtTx, prevSurplusTx] = await Promise.all([
      tx.storefrontWalletTransaction.findFirst({ where: { reference: sfDebtRef } }),
      tx.walletTransaction.findFirst({ where: { reference: mainDebtRef } }),
      tx.walletTransaction.findFirst({ where: { reference: surplusRef } }),
    ]);

    if (prevSfDebtTx || prevMainDebtTx || prevSurplusTx) {
      const sfAppliedGHS = prevSfDebtTx ? Math.round(prevSfDebtTx.amount) / 100 : 0;
      const mainAppliedGHS = prevMainDebtTx ? Math.round(prevMainDebtTx.amount * 100) / 100 : 0;
      const surplusCreditedGHS = prevSurplusTx ? Math.round(prevSurplusTx.amount * 100) / 100 : 0;
      const curUser = await tx.user.findUnique({
        where: { id: userId },
        select: { balance: true, storefrontWallet: { select: { balance: true } } },
      });
      const remSf = curUser?.storefrontWallet && curUser.storefrontWallet.balance < 0
        ? Math.abs(curUser.storefrontWallet.balance) / 100
        : 0;
      const remMain = curUser && curUser.balance < 0 ? Math.abs(curUser.balance) : 0;
      const remainingDebtGHS = Math.round((remSf + remMain) * 100) / 100;
      const totalDebtRecoveredGHS = Math.round((sfAppliedGHS + mainAppliedGHS) * 100) / 100;

      return {
        alreadySettled: true,
        orders: [] as SettleBuyNowResult["orders"],
        createdIds: [] as number[],
        debtRecovered: {
          paidAmountGHS: expectedTotal,
          sfAppliedGHS,
          mainAppliedGHS,
          totalDebtRecoveredGHS,
          surplusCreditedGHS,
          remainingDebtGHS,
          message:
            surplusCreditedGHS > 0
              ? `Order cancelled due to outstanding balance. GHS ${totalDebtRecoveredGHS.toFixed(2)} cleared your debt and GHS ${surplusCreditedGHS.toFixed(2)} was deposited to your Main Wallet.`
              : `Order cancelled due to outstanding balance. GHS ${totalDebtRecoveredGHS.toFixed(2)} was applied to your balance (GHS ${remainingDebtGHS.toFixed(2)} remaining).`,
        },
      };
    }

    // Intercept Buy Now payment if user has a negative Main Wallet or Storefront Wallet balance.
    // Do NOT create or dispatch orders; recover debt first and deposit any surplus to Main Wallet.
    const account = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        balance: true,
        storefrontWallet: {
          select: { id: true, balance: true, pendingBalance: true },
        },
      },
    });

    const sfWallet = account?.storefrontWallet ?? null;
    const sfDebtP = sfWallet && sfWallet.balance < 0 ? Math.abs(sfWallet.balance) : 0;
    const mainDebtGhs = account && account.balance < 0 ? Math.round(Math.abs(account.balance) * 100) / 100 : 0;

    if (account && (sfDebtP > 0 || mainDebtGhs > 0)) {
      let remainingGhs = expectedTotal;
      let sfAppliedP = 0;
      let mainAppliedGhs = 0;
      let surplusGhs = 0;

      // Priority 1: Storefront Wallet negative balance
      if (sfWallet && sfDebtP > 0 && remainingGhs > 0) {
        const remainingP = Math.round(remainingGhs * 100);
        sfAppliedP = Math.min(remainingP, sfDebtP);
        const sfBefore = sfWallet.balance;
        const sfAfter = sfBefore + sfAppliedP;

        await tx.storefrontWallet.update({
          where: { id: sfWallet.id },
          data: { balance: sfAfter },
        });
        await tx.storefrontWalletTransaction.create({
          data: {
            walletId: sfWallet.id,
            type: "ADJUSTMENT",
            amount: sfAppliedP,
            balanceBefore: sfBefore,
            balanceAfter: sfAfter,
            pendingBefore: sfWallet.pendingBalance,
            pendingAfter: sfWallet.pendingBalance,
            reference: sfDebtRef,
            description: `Debt recovery from Buy Now payment ${reference} — order cancelled due to outstanding balance`,
          },
        });
        remainingGhs = Math.round((remainingGhs - sfAppliedP / 100) * 100) / 100;
      }

      // Priority 2: Main Wallet negative balance
      let mainBalCursor = account.balance;
      if (mainDebtGhs > 0 && remainingGhs > 0) {
        mainAppliedGhs = Math.round(Math.min(remainingGhs, mainDebtGhs) * 100) / 100;
        mainBalCursor = Math.round((mainBalCursor + mainAppliedGhs) * 100) / 100;

        await tx.user.update({
          where: { id: account.id },
          data: { balance: mainBalCursor },
        });
        await tx.walletTransaction.create({
          data: {
            userId: account.id,
            type: "CREDIT",
            amount: mainAppliedGhs,
            status: "APPROVED",
            reference: mainDebtRef,
            note: `Debt recovery from Buy Now payment ${reference} — order cancelled due to outstanding balance`,
          },
        });
        remainingGhs = Math.round((remainingGhs - mainAppliedGhs) * 100) / 100;
      }

      // Any surplus goes to Main Wallet
      if (remainingGhs > 0) {
        surplusGhs = remainingGhs;
        mainBalCursor = Math.round((mainBalCursor + surplusGhs) * 100) / 100;

        await tx.user.update({
          where: { id: account.id },
          data: { balance: mainBalCursor },
        });
        await tx.walletTransaction.create({
          data: {
            userId: account.id,
            type: "CREDIT",
            amount: surplusGhs,
            status: "APPROVED",
            reference: surplusRef,
            note: `Balance after debt recovery from Buy Now payment ${reference} — order cancelled due to outstanding balance`,
          },
        });
      }

      const sfAppliedGHS = Math.round(sfAppliedP) / 100;
      const totalDebtRecoveredGHS = Math.round((sfAppliedGHS + mainAppliedGhs) * 100) / 100;
      const remSfGHS = Math.max(0, sfDebtP - sfAppliedP) / 100;
      const remMainGHS = Math.max(0, mainDebtGhs - mainAppliedGhs);
      const remainingDebtGHS = Math.round((remSfGHS + remMainGHS) * 100) / 100;

      const message =
        surplusGhs > 0
          ? `Your order (${reference}) was cancelled because you had an outstanding negative balance. GHS ${totalDebtRecoveredGHS.toFixed(2)} was deducted to clear your balance, and the remaining GHS ${surplusGhs.toFixed(2)} has been credited to your Main Wallet.`
          : `Your order (${reference}) was cancelled because you have an outstanding negative balance. GHS ${totalDebtRecoveredGHS.toFixed(2)} has been applied to reduce your debt. Remaining balance owed: GHS ${remainingDebtGHS.toFixed(2)}.`;

      await tx.notification.create({
        data: {
          userId: account.id,
          type: "WARNING",
          title: "Order cancelled — balance recovered",
          message,
          link: "/dashboard/transactions",
        },
      });

      return {
        alreadySettled: false,
        orders: [] as SettleBuyNowResult["orders"],
        createdIds: [] as number[],
        auditEmail: account.email,
        debtRecovered: {
          paidAmountGHS: expectedTotal,
          sfAppliedGHS,
          mainAppliedGHS: mainAppliedGhs,
          totalDebtRecoveredGHS,
          surplusCreditedGHS: surplusGhs,
          remainingDebtGHS,
          message,
        },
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
      debtRecovered: undefined as DebtRecoverySummary | undefined,
    };
  });

  await deletePendingBuyNowCheckout(reference);

  if (txResult.debtRecovered) {
    if (!txResult.alreadySettled) {
      await recordAudit({
        userId,
        actorLabel: (txResult as any).auditEmail || userId,
        action: "debt.auto_recovered_buy_now",
        target: `buy_now:${reference}`,
        newValue: JSON.stringify(txResult.debtRecovered),
      }).catch(() => {});
    }
    return {
      settled: true,
      alreadySettled: txResult.alreadySettled,
      orders: [],
      totalAmount: expectedTotal,
      debtRecovered: txResult.debtRecovered,
    };
  }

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
