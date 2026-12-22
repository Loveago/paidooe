import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";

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
            customerName: true,
            customerPhone: true,
            customerEmail: true,
            sellingPriceGHS: true,
            costPriceGHS: true,
            profitGHS: true,
            storefront: {
              select: { name: true, slug: true },
            },
          },
        },
        statusHistory: {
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

    return NextResponse.json({ order });
  } catch (err) {
    return handleRouteError(err);
  }
}
