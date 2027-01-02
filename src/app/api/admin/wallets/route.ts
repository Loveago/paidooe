import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  try {
    await requireStaff();
    const { searchParams } = new URL(request.url);

    // 1. Live search suggestions (e.g., combobox or fast lookup)
    const search = searchParams.get("search")?.trim();
    if (search) {
      const suggestions = await prisma.user.findMany({
        where: {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
          ],
        },
        take: 8,
        orderBy: { balance: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          balance: true,
        },
      });
      return NextResponse.json({ suggestions });
    }

    // 2. Single User Detail Mode: tracking a specific user's wallet & activities
    const userId = searchParams.get("userId")?.trim();
    if (userId) {
      // Self-heal: ensure user's historical orders, refunds, and opening balance have ledger records
      const { reconcileUserWalletLedger } = await import("@/lib/orders");
      await reconcileUserWalletLedger(userId);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          balance: true,
          affiliateBalance: true,
          createdAt: true,
          lastLoginAt: true,
          pricingProfile: { select: { id: true, name: true, type: true } },
          storefrontWallet: {
            select: {
              id: true,
              balance: true,
              pendingBalance: true,
            },
          },
        },
      });

      if (!user) {
        return apiError(404, "User not found");
      }

      // Financial stats aggregation
      const [
        topupsAgg,
        refundsAgg,
        adjCreditAgg,
        adjDebitAgg,
        debitsAgg,
        ordersSuccessAgg,
        totalOrdersCount,
        successOrdersCount,
        failedOrdersCount,
      ] = await Promise.all([
        prisma.walletTransaction.aggregate({
          where: {
            userId,
            type: "TOPUP",
            status: "APPROVED",
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.walletTransaction.aggregate({
          where: {
            userId,
            type: "REFUND",
            status: "APPROVED",
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.walletTransaction.aggregate({
          where: {
            userId,
            type: "ADJUSTMENT",
            status: "APPROVED",
            amount: { gt: 0 },
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.walletTransaction.aggregate({
          where: {
            userId,
            type: "ADJUSTMENT",
            status: "APPROVED",
            amount: { lt: 0 },
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.walletTransaction.aggregate({
          where: {
            userId,
            type: "DEBIT",
            status: "APPROVED",
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.order.aggregate({
          where: {
            userId,
            status: "SUCCESS",
            source: { not: "STOREFRONT" },
            isSandbox: false,
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        prisma.order.count({
          where: { userId, source: { not: "STOREFRONT" }, isSandbox: false },
        }),
        prisma.order.count({
          where: { userId, status: "SUCCESS", source: { not: "STOREFRONT" }, isSandbox: false },
        }),
        prisma.order.count({
          where: { userId, status: "FAILED", source: { not: "STOREFRONT" }, isSandbox: false },
        }),
      ]);

      const totalTopupsOnly = topupsAgg._sum.amount ?? 0;
      const totalRefunds = refundsAgg._sum.amount ?? 0;
      const totalAdjCredits = adjCreditAgg._sum.amount ?? 0;
      const totalAdjDebits = Math.abs(adjDebitAgg._sum.amount ?? 0);
      const totalOrderDebits = debitsAgg._sum.amount ?? 0;

      const totalIn = Number((totalTopupsOnly + totalRefunds + totalAdjCredits).toFixed(2));
      const totalOut = Number((totalOrderDebits + totalAdjDebits).toFixed(2));
      const netFlow = Number((totalIn - totalOut).toFixed(2));
      const isReconciled = Math.abs(user.balance - netFlow) < 0.01;

      // Pagination & filters for transactions
      const rawTxSize = (searchParams.get("txPageSize") ?? "15").toLowerCase();
      const txShowAll = rawTxSize === "all";
      const txPage = txShowAll ? 1 : Math.max(1, Number(searchParams.get("txPage") ?? 1));
      const txPageSize = txShowAll ? 5000 : Math.min(200, Math.max(1, Number(rawTxSize) || 15));
      const txType = searchParams.get("txType") || undefined;
      const txStatus = searchParams.get("txStatus") || undefined;

      const txWhere: Prisma.WalletTransactionWhereInput = { userId };
      if (txType) txWhere.type = txType;
      if (txStatus) txWhere.status = txStatus;

      const [transactions, txTotal, allApprovedTx] = await Promise.all([
        prisma.walletTransaction.findMany({
          where: txWhere,
          orderBy: { createdAt: "desc" },
          skip: (txPage - 1) * txPageSize,
          take: txPageSize,
          include: {
            sendClaim: {
              select: {
                id: true,
                transactionReference: true,
                senderPhone: true,
                status: true,
              },
            },
          },
        }),
        prisma.walletTransaction.count({ where: txWhere }),
        prisma.walletTransaction.findMany({
          where: { userId, status: "APPROVED" },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, type: true, amount: true, reference: true },
        }),
      ]);

      // Compute running Main Wallet balanceBefore / balanceAfter for every approved transaction
      const txBalanceMap = new Map<string, { before: number; after: number }>();
      const orderMainBalanceMap = new Map<number, { before: number; after: number }>();
      let runningBal = 0;
      for (const t of allApprovedTx) {
        const isCredit =
          t.type === "TOPUP" ||
          t.type === "REFUND" ||
          t.type === "CREDIT" ||
          (t.type === "ADJUSTMENT" && t.amount > 0);
        const delta = t.type === "ADJUSTMENT" ? t.amount : isCredit ? Math.abs(t.amount) : -Math.abs(t.amount);
        const before = Number(runningBal.toFixed(2));
        runningBal = Number((runningBal + delta).toFixed(2));
        const after = runningBal;
        txBalanceMap.set(t.id, { before, after });
        if (t.type === "DEBIT" && t.reference?.startsWith("order:")) {
          const ordId = parseInt(t.reference.slice("order:".length), 10);
          if (Number.isInteger(ordId) && ordId > 0) {
            orderMainBalanceMap.set(ordId, { before, after });
          }
        }
      }

      const transactionsWithBalance = transactions.map((t) => {
        const bal = txBalanceMap.get(t.id);
        return {
          ...t,
          balanceBefore: bal?.before ?? null,
          balanceAfter: bal?.after ?? null,
        };
      });

      // Pagination & source filter for orders activity
      const rawOrderSize = (searchParams.get("orderPageSize") ?? "10").toLowerCase();
      const orderShowAll = rawOrderSize === "all";
      const orderPage = orderShowAll ? 1 : Math.max(1, Number(searchParams.get("orderPage") ?? 1));
      const orderPageSize = orderShowAll ? 5000 : Math.min(200, Math.max(1, Number(rawOrderSize) || 10));
      const orderFilter = (searchParams.get("orderFilter") || "ALL").toUpperCase(); // ALL | DASHBOARD | STOREFRONT | AFFILIATE

      let orderWhere: Prisma.OrderWhereInput = { userId };
      if (orderFilter === "DASHBOARD") {
        orderWhere = { userId, source: { not: "STOREFRONT" }, isSandbox: false };
      } else if (orderFilter === "STOREFRONT") {
        orderWhere = { userId, source: "STOREFRONT", isSandbox: false };
      } else if (orderFilter === "AFFILIATE") {
        orderWhere = {
          affiliateCommissions: { some: { beneficiaryId: userId } },
          isSandbox: false,
        };
      }

      const [orders, orderTotal, sfTxAll] = await Promise.all([
        prisma.order.findMany({
          where: orderWhere,
          orderBy: { createdAt: "desc" },
          skip: (orderPage - 1) * orderPageSize,
          take: orderPageSize,
          select: {
            id: true,
            network: true,
            gbAmount: true,
            amount: true,
            status: true,
            source: true,
            phoneNumber: true,
            createdAt: true,
            batch: { select: { batchCode: true } },
            storefrontOrder: {
              select: {
                seq: true,
                paymentReference: true,
                sellingPrice: true,
                productCost: true,
                commission: true,
              },
            },
            affiliateCommissions: {
              where: { beneficiaryId: userId },
              select: { amount: true, status: true, tierLevel: true },
              take: 1,
            },
          },
        }),
        prisma.order.count({ where: orderWhere }),
        user.storefrontWallet
          ? prisma.storefrontWalletTransaction.findMany({
              where: { walletId: user.storefrontWallet.id },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: {
                id: true,
                type: true,
                amount: true,
                balanceBefore: true,
                balanceAfter: true,
                pendingBefore: true,
                pendingAfter: true,
                reference: true,
                description: true,
                createdAt: true,
              },
            })
          : Promise.resolve([]),
      ]);

      // Map storefront order reference -> latest balanceBefore/balanceAfter (preferring COMMISSION_RELEASE, then COMMISSION)
      const sfBalanceByRef = new Map<
        string,
        {
          before: number;
          after: number;
          pendingBefore: number;
          pendingAfter: number;
        }
      >();
      for (const st of sfTxAll) {
        if (!st.reference) continue;
        const existing = sfBalanceByRef.get(st.reference);
        if (!existing || st.type === "COMMISSION_RELEASE") {
          sfBalanceByRef.set(st.reference, {
            before: st.balanceBefore / 100,
            after: st.balanceAfter / 100,
            pendingBefore: (st.pendingBefore ?? 0) / 100,
            pendingAfter: (st.pendingAfter ?? 0) / 100,
          });
        }
      }

      const ordersWithBalances = orders.map((o) => {
        const mainBal = orderMainBalanceMap.get(o.id) ?? null;
        const sfRef = o.storefrontOrder
          ? `CT-ST-${String(o.storefrontOrder.seq).padStart(5, "0")}`
          : null;
        const sfBal = sfRef ? sfBalanceByRef.get(sfRef) ?? null : null;
        const affComm = o.affiliateCommissions?.[0] ?? null;

        return {
          ...o,
          mainBalanceBefore: mainBal?.before ?? null,
          mainBalanceAfter: mainBal?.after ?? null,
          storeBalanceBefore: sfBal?.before ?? null,
          storeBalanceAfter: sfBal?.after ?? null,
          storePendingBefore: sfBal?.pendingBefore ?? null,
          storePendingAfter: sfBal?.pendingAfter ?? null,
          affiliateCommission: affComm ? affComm.amount : null,
        };
      });

      // Storefront ledger filters: Withdrawable Profit & Pending Clearance
      const rawSfSize = (searchParams.get("sfPageSize") ?? "15").toLowerCase();
      const sfShowAll = rawSfSize === "all";
      const sfPage = sfShowAll ? 1 : Math.max(1, Number(searchParams.get("sfPage") ?? 1));
      const sfPageSize = sfShowAll ? 5000 : Math.min(200, Math.max(1, Number(rawSfSize) || 15));
      const withdrawableAll = sfTxAll.filter((t) =>
        ["COMMISSION_RELEASE", "WITHDRAWAL", "ADJUSTMENT"].includes(t.type)
      );
      const pendingClearanceAll = sfTxAll.filter((t) =>
        ["COMMISSION", "COMMISSION_REVERSAL", "COMMISSION_RELEASE"].includes(t.type)
      );

      const withdrawableItems = withdrawableAll
        .slice((sfPage - 1) * sfPageSize, sfPage * sfPageSize)
        .map((t) => ({
          id: t.id,
          type: t.type,
          amountGHS: t.amount / 100,
          balanceBeforeGHS: t.balanceBefore / 100,
          balanceAfterGHS: t.balanceAfter / 100,
          reference: t.reference,
          description: t.description,
          createdAt: t.createdAt,
        }));

      const pendingClearanceItems = pendingClearanceAll
        .slice((sfPage - 1) * sfPageSize, sfPage * sfPageSize)
        .map((t) => ({
          id: t.id,
          type: t.type,
          amountGHS: t.amount / 100,
          pendingBeforeGHS: (t.pendingBefore ?? 0) / 100,
          pendingAfterGHS: (t.pendingAfter ?? 0) / 100,
          balanceBeforeGHS: t.balanceBefore / 100,
          balanceAfterGHS: t.balanceAfter / 100,
          reference: t.reference,
          description: t.description,
          createdAt: t.createdAt,
        }));

      // Full Commission Clearance Ledger matching customer's exact WalletLedgerView (with View Order links)
      const sfPageSlice = sfTxAll.slice((sfPage - 1) * sfPageSize, sfPage * sfPageSize);
      const sfSeqs = Array.from(
        new Set(
          sfPageSlice
            .map((t) => {
              const m = (t.reference || "").match(/^(?:CT|CDI|CF|TSK)-ST-0*(\d+)$/i);
              return m ? Number(m[1]) : null;
            })
            .filter((n): n is number => typeof n === "number" && n > 0)
        )
      );
      const sfOrdersForLinks =
        sfSeqs.length > 0
          ? await prisma.storefrontOrder.findMany({
              where: { seq: { in: sfSeqs } },
              select: { seq: true, underlyingOrderId: true, paymentReference: true },
            })
          : [];
      const sfOrderLinkMap = new Map<number, { orderId: number | null; orderRef: string | null }>();
      for (const so of sfOrdersForLinks) {
        sfOrderLinkMap.set(so.seq, {
          orderId: so.underlyingOrderId ?? null,
          orderRef: so.paymentReference ?? null,
        });
      }

      const commissionClearanceItems = sfPageSlice.map((t) => {
        const m = (t.reference || "").match(/^(?:CT|CDI|CF|TSK)-ST-0*(\d+)$/i);
        const link = m ? sfOrderLinkMap.get(Number(m[1])) : undefined;
        return {
          id: t.id,
          type: t.type,
          amount: t.amount,
          balanceBefore: t.balanceBefore,
          balanceAfter: t.balanceAfter,
          pendingBefore: t.pendingBefore,
          pendingAfter: t.pendingAfter,
          reference: t.reference,
          description: t.description,
          createdAt: t.createdAt.toISOString(),
          orderId: link?.orderId ?? null,
          orderRef: link?.orderRef ?? null,
        };
      });

      return NextResponse.json({
        user: {
          ...user,
          storefrontBalanceGHS: user.storefrontWallet ? user.storefrontWallet.balance / 100 : 0,
          storefrontPendingGHS: user.storefrontWallet ? user.storefrontWallet.pendingBalance / 100 : 0,
        },
        stats: {
          totalIn,
          totalOut,
          netFlow,
          isReconciled,
          totalTopups: totalTopupsOnly + totalAdjCredits,
          topupsOnly: totalTopupsOnly,
          totalTopupsCount: (topupsAgg._count._all ?? 0) + (adjCreditAgg._count._all ?? 0),
          totalDebits: totalOut,
          totalDebitsCount: (debitsAgg._count._all ?? 0) + (adjDebitAgg._count._all ?? 0),
          totalRefunds,
          totalRefundsCount: refundsAgg._count._all ?? 0,
          totalOrdersCount,
          totalOrderSpend: ordersSuccessAgg._sum.amount ?? 0,
          successOrdersCount,
          failedOrdersCount,
        },
        transactions: {
          items: transactionsWithBalance,
          total: txTotal,
          page: txPage,
          pageSize: txPageSize,
          pages: Math.ceil(txTotal / txPageSize),
        },
        orders: {
          items: ordersWithBalances,
          total: orderTotal,
          page: orderPage,
          pageSize: orderPageSize,
          pages: Math.ceil(orderTotal / orderPageSize),
        },
        withdrawableLedger: {
          items: withdrawableItems,
          total: withdrawableAll.length,
          page: sfPage,
          pageSize: sfPageSize,
          pages: Math.max(1, Math.ceil(withdrawableAll.length / sfPageSize)),
        },
        pendingClearanceLedger: {
          items: pendingClearanceItems,
          total: pendingClearanceAll.length,
          page: sfPage,
          pageSize: sfPageSize,
          pages: Math.max(1, Math.ceil(pendingClearanceAll.length / sfPageSize)),
        },
        commissionClearanceLedger: {
          items: commissionClearanceItems,
          total: sfTxAll.length,
          page: sfPage,
          pageSize: sfPageSize,
          pages: Math.max(1, Math.ceil(sfTxAll.length / sfPageSize)),
        },
      });
    }

    // 3. Directory Mode: platform-wide overview & searchable users table
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 20)));
    const q = searchParams.get("q")?.trim();
    const balanceFilter = searchParams.get("balance");
    const role = searchParams.get("role");

    const where: Prisma.UserWhereInput = {};
    if (role) where.role = role;
    if (balanceFilter === "positive") where.balance = { gt: 0 };
    else if (balanceFilter === "zero") where.balance = 0;
    else if (balanceFilter === "negative") where.balance = { lt: 0 };

    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ];
    }

    const [systemBalanceAgg, activeWalletsCount, zeroBalanceCount, negativeBalanceCount, users, total] =
      await Promise.all([
        prisma.user.aggregate({
          _sum: { balance: true },
        }),
        prisma.user.count({ where: { balance: { gt: 0 } } }),
        prisma.user.count({ where: { balance: 0 } }),
        prisma.user.count({ where: { balance: { lt: 0 } } }),
        prisma.user.findMany({
          where,
          orderBy: { balance: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            status: true,
            balance: true,
            createdAt: true,
            lastLoginAt: true,
            _count: {
              select: {
                orders: true,
                walletTransactions: true,
              },
            },
          },
        }),
        prisma.user.count({ where }),
      ]);

    return NextResponse.json({
      overview: {
        totalPlatformBalance: systemBalanceAgg._sum.balance ?? 0,
        activeWalletsCount,
        zeroBalanceCount,
        negativeBalanceCount,
      },
      users,
      total,
      page,
      pageSize,
      pages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
