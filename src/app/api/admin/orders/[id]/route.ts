import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { loadProviderPricingStore, resolveOrderCostPrice } from "@/lib/provider-pricing";

/**
 * Full details for a single order (admin popup on /admin/orders).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff();
    const { id } = await params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return apiError(400, "Invalid order ID");
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            phone: true,
            role: true,
          },
        },
        dataPackage: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchCode: true,
            status: true,
          },
        },
        apiCredential: {
          select: {
            name: true,
            keyPrefix: true,
          },
        },
        storefrontOrder: {
          select: {
            seq: true,
            paymentReference: true,
            sellingPrice: true,
            productCost: true,
            commission: true,
            commissionState: true,
            storefront: {
              select: { name: true, slug: true },
            },
          },
        },
        affiliateCommissions: {
          orderBy: { agentCost: "asc" },
          select: {
            id: true,
            amount: true,
            subAgentCost: true,
            agentCost: true,
            tierLevel: true,
            status: true,
            beneficiary: {
              select: {
                name: true,
                username: true,
                email: true,
              },
            },
          },
        },
        history: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            status: true,
            previousStatus: true,
            note: true,
            changedBy: true,
            createdAt: true,
          },
        },
        apiLogs: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            provider: true,
            action: true,
            statusCode: true,
            success: true,
            errorMessage: true,
            durationMs: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) return apiError(404, "Order not found");

    // Build hierarchical Profit Analysis chain: Admin -> Agent -> Sub-agent Tier(s) -> Storefront
    // plus any profit/commission debits & refunds recorded on the order.
    const profitAnalysis: Array<{
      label: string;
      profit: number | null;
      sp: number;
      cp: number | null;
      detail?: string;
      reversed?: boolean;
    }> = [];

    const refundDebits: Array<{
      label: string;
      amount: number; // positive = refunded credit, negative = debited/reversed
      detail?: string;
      createdAt?: string;
    }> = [];

    const isRefundedOrCancelled = ["CANCELLED", "REFUNDED", "FAILED", "FAILED_REFUNDED"].includes(
      order.status
    );

    const comms = [...(order.affiliateCommissions ?? [])].sort(
      (a, b) => a.agentCost - b.agentCost || b.tierLevel - a.tierLevel
    );
    const adminSellingPrice =
      comms.length > 0
        ? comms[0].agentCost
        : order.storefrontOrder
          ? order.storefrontOrder.productCost / 100
          : order.amount;

    const pricingStore = await loadProviderPricingStore({ autoSyncStale: true });
    const resolvedCost = resolveOrderCostPrice(
      {
        provider: order.provider,
        network: order.network,
        gbAmount: order.gbAmount,
        packageId: order.packageId,
      },
      pricingStore
    );

    const adminCost = resolvedCost.costPrice;
    const rawAdminProfit =
      adminCost !== null ? Math.round((adminSellingPrice - adminCost) * 100) / 100 : null;
    const adminProfit =
      rawAdminProfit !== null && isRefundedOrCancelled ? 0 : rawAdminProfit;

    profitAnalysis.push({
      label: "Admin profit",
      profit: adminProfit,
      sp: adminSellingPrice,
      cp: adminCost,
      reversed: isRefundedOrCancelled && rawAdminProfit !== null && rawAdminProfit > 0,
      detail: isRefundedOrCancelled
        ? `Reversed/excluded (${order.status})${adminCost !== null ? ` · Orig. profit: GHS ${rawAdminProfit?.toFixed(2)} · Source: ${resolvedCost.sourceLabel}` : ""}`
        : adminCost !== null
          ? `Cost source: ${resolvedCost.sourceLabel}`
          : "Cost price not set yet (sync API prices or set on Packages / Settings)",
    });

    if (isRefundedOrCancelled && rawAdminProfit !== null && rawAdminProfit > 0) {
      refundDebits.push({
        label: "Admin profit reversed",
        amount: -Math.abs(rawAdminProfit),
        detail: `Order status is ${order.status}`,
      });
    }

    comms.forEach((c, idx) => {
      const label = idx === 0 ? "Agent profit" : `Sub-agent Tier ${idx}`;
      const isReversed = c.status === "REVERSED";
      const partnerName = c.beneficiary?.name || c.beneficiary?.email || "Partner";
      profitAnalysis.push({
        label,
        profit: isReversed ? -Math.abs(c.amount) : c.amount,
        sp: c.subAgentCost,
        cp: c.agentCost,
        reversed: isReversed,
        detail: `${partnerName}${c.status !== "PAID" ? ` · ${c.status}` : ""}`,
      });
      if (isReversed) {
        refundDebits.push({
          label: `${label} debit (commission reversed)`,
          amount: -Math.abs(c.amount),
          detail: `Debited from ${partnerName}'s affiliate wallet`,
        });
      }
    });

    // Check wallet refund transaction for this order
    const walletRefundTxs = await prisma.walletTransaction.findMany({
      where: {
        OR: [
          { reference: `REF-ORDER-${order.id}` },
          { reference: `refund:${order.id}` },
          { reference: `REFUND-ORDER-${order.id}` },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { amount: true, note: true, status: true, createdAt: true },
    });
    for (const tx of walletRefundTxs) {
      refundDebits.push({
        label: "Wallet refund credited",
        amount: Math.abs(Number(tx.amount)),
        detail: tx.note || `Refund (${tx.status})`,
        createdAt: tx.createdAt.toISOString(),
      });
    }

    if (order.storefrontOrder) {
      const sf = order.storefrontOrder;
      const sfCommissionReversed = sf.commissionState === "REVERSED";
      const sfCommissionGHS = sf.commission / 100;
      profitAnalysis.push({
        label: `Storefront (${sf.storefront?.name || sf.storefront?.slug || "Store"})`,
        profit: sfCommissionReversed ? -Math.abs(sfCommissionGHS) : sfCommissionGHS,
        sp: sf.sellingPrice / 100,
        cp: sf.productCost / 100,
        reversed: sfCommissionReversed,
        detail: `/${sf.storefront?.slug || ""}${sfCommissionReversed ? " · Commission REVERSED" : ""}`,
      });

      const { storefrontOrderCode } = await import("@/lib/storefront");
      const orderCode = storefrontOrderCode(sf.seq);
      const sfTxs = await prisma.storefrontWalletTransaction.findMany({
        where: {
          OR: [
            { reference: `REF-COST-ORDER-${order.id}` },
            {
              type: "COMMISSION_REVERSAL",
              OR: [
                { reference: { contains: sf.paymentReference } },
                { reference: { contains: orderCode } },
                { description: { contains: orderCode } },
              ],
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        select: { type: true, amount: true, description: true, createdAt: true },
      });

      let sawSfCommissionDebit = false;
      for (const tx of sfTxs) {
        const amtGHS = Math.round((Math.abs(tx.amount) / 100) * 100) / 100;
        if (tx.type === "COMMISSION_REVERSAL") {
          sawSfCommissionDebit = true;
          refundDebits.push({
            label: "Storefront commission debit",
            amount: -amtGHS,
            detail: tx.description || `Reversed on ${orderCode}`,
            createdAt: tx.createdAt.toISOString(),
          });
        } else {
          refundDebits.push({
            label: "Storefront payout refund credited",
            amount: amtGHS,
            detail: tx.description || `Refunded to storefront payout (${orderCode})`,
            createdAt: tx.createdAt.toISOString(),
          });
        }
      }

      if (sfCommissionReversed && !sawSfCommissionDebit && sfCommissionGHS > 0) {
        refundDebits.push({
          label: "Storefront commission debit",
          amount: -Math.abs(sfCommissionGHS),
          detail: `Commission state: REVERSED (${orderCode})`,
        });
      }
    }

    return NextResponse.json({
      order: {
        ...order,
        statusHistory: order.history,
        profitAnalysis,
        refundDebits,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
