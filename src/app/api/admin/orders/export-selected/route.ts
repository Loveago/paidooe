import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { buildOrdersWorkbook } from "@/lib/order-export";
import { handleRouteError, apiError } from "@/lib/api-helpers";

/**
 * Exports any selected list of orders (regardless of status) to an Excel (.xlsx) workbook.
 */
export async function POST(request: NextRequest) {
  try {
    const staff = await requireStaff();
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body?.orderIds) ? body.orderIds : [];
    const orderIds = Array.from(
      new Set(rawIds.map((id: unknown) => Number(id)).filter((n: number) => Number.isInteger(n) && n > 0))
    ) as number[];

    if (orderIds.length === 0) {
      return apiError(400, "Select at least one order to export.");
    }

    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      orderBy: { createdAt: "asc" },
      include: {
        dataPackage: { select: { name: true } },
        batch: { select: { batchCode: true } },
      },
    });

    if (orders.length === 0) {
      return apiError(404, "No matching orders found.");
    }

    const networks = Array.from(new Set(orders.map((o) => o.network)));
    const networkLabel = networks.length === 1 ? networks[0] : "MIXED";
    const exportCode = `SEL-${Date.now()}`;

    const buffer = await buildOrdersWorkbook(
      orders.map((o) => ({
        id: o.id,
        phoneNumber: o.phoneNumber,
        gbAmount: o.gbAmount,
        amount: o.amount,
        packageName: o.dataPackage?.name ?? null,
        batchCode: o.batch?.batchCode ?? null,
      })),
      {
        network: networkLabel,
        exportCode,
        exportedBy: staff.email || staff.id,
        exportedAt: new Date(),
        isReexport: true,
      }
    );

    const fileName = `selected-orders-${orders.length}-${exportCode}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
