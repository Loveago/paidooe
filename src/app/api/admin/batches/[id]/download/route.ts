import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { buildOrdersWorkbook } from "@/lib/order-export";
import { handleRouteError, apiError } from "@/lib/api-helpers";

/**
 * Directly downloads an Excel file containing ALL orders in a batch
 * (including already-processed / completed / failed orders).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaff();
    const { id } = await params;

    const batch = await prisma.orderBatch.findUnique({
      where: { id },
      include: {
        orders: {
          orderBy: { createdAt: "asc" },
          include: {
            dataPackage: { select: { name: true } },
          },
        },
      },
    });

    if (!batch) return apiError(404, "Batch not found");
    if (batch.orders.length === 0) return apiError(400, "No orders found in this batch");

    const buffer = await buildOrdersWorkbook(
      batch.orders.map((o) => ({
        id: o.id,
        phoneNumber: o.phoneNumber,
        gbAmount: o.gbAmount,
        amount: o.amount,
        packageName: o.dataPackage?.name ?? null,
        batchCode: batch.batchCode,
      })),
      {
        network: batch.network,
        exportCode: batch.batchCode,
        exportedBy: staff.email || staff.id,
        exportedAt: new Date(),
        isReexport: true,
      }
    );

    const safeCode = batch.batchCode.replace(/[^a-zA-Z0-9_-]/g, "_");
    const fileName = `batch-${safeCode}.xlsx`;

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
