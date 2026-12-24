import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { getPendingRefundOrderIdsForUser } from "@/lib/refund-requests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const pendingOrderIds = await getPendingRefundOrderIdsForUser(user.id);
    return NextResponse.json({ pendingOrderIds });
  } catch (err) {
    return handleRouteError(err);
  }
}
