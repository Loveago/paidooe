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
    const profitAnalysis: Array<{
      label: string;
      profit: number | null;
      sp: number;
      cp: number | null;
      detail?: string;
    }> = [];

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
    const adminProfit =
      adminCost !== null ? Math.round((adminSellingPrice - adminCost) * 100) / 100 : null;

    profitAnalysis.push({
      label: "Admin profit",
      profit: adminProfit,
      sp: adminSellingPrice,
      cp: adminCost,
      detail:
        adminCost !== null
          ? `Cost source: ${resolvedCost.sourceLabel}`
          : "Cost price not set yet (sync API prices or set on Packages / Settings)",
    });

    comms.forEach((c, idx) => {
      const label =
        idx === 0 ? "Agent profit" : `Sub-agent Tier ${idx}`;
      profitAnalysis.push({
        label,
        profit: c.amount,
        sp: c.subAgentCost,
        cp: c.agentCost,
        detail: `${c.beneficiary?.name || c.beneficiary?.email || "Partner"}${c.status !== "PAID" ? ` · ${c.status}` : ""}`,
      });
    });

    if (order.storefrontOrder) {
      const sf = order.storefrontOrder;
      profitAnalysis.push({
        label: `Storefront (${sf.storefront?.name || sf.storefront?.slug || "Store"})`,
        profit: sf.commission / 100,
        sp: sf.sellingPrice / 100,
        cp: sf.productCost / 100,
        detail: `/${sf.storefront?.slug || ""}`,
      });
    }

    return NextResponse.json({
      order: {
        ...order,
        statusHistory: order.history,
        profitAnalysis,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
