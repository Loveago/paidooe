import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { getPendingRefundCount } from "@/lib/refund-requests";

/**
 * Returns real-time counts for admin navigation badges:
 * - pendingOrders: orders awaiting processing (status = PENDING)
 * - underReviewReports: customer not-received reports requiring admin review (status = UNDER_REVIEW)
 */
export async function GET() {
  try {
    await requireStaff();

    const [
      pendingOrders,
      underReviewReports,
      pendingWithdrawals,
      pendingMtn,
      pendingStorefrontApps,
      pendingApiApps,
      pendingRefundRequests,
    ] = await Promise.all([
      prisma.order.count({
        where: { status: "PENDING" },
      }),
      prisma.deliveryReport.count({
        where: { status: "UNDER_REVIEW" },
      }),
      prisma.storefrontWithdrawal.count({
        where: { status: "PENDING" },
      }),
      prisma.mtnVerificationRequest.count({
        where: { status: "SUBMITTED" },
      }),
      prisma.storefront.count({
        where: { status: "PENDING" },
      }),
      prisma.apiApplication.count({
        where: { status: "PENDING" },
      }),
      getPendingRefundCount().catch(() => 0),
    ]);

    return NextResponse.json({
      pendingOrders,
      underReviewReports,
      pendingWithdrawals,
      pendingMtn,
      pendingStorefrontApps,
      pendingApiApps,
      pendingRefundRequests,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
