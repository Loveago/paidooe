import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { syncProcessingTopUpGhOrders } from "@/lib/provider-apis/router";
import { handleRouteError } from "@/lib/api-helpers";

/**
 * Triggers a grouped delivery-status sync for all PROCESSING TopUpGH orders.
 * Safe to call from the VPS background worker via `x-internal-cron-secret`.
 */
export async function POST(req: Request) {
  try {
    const internalSecret = process.env.INTERNAL_CRON_SECRET;
    const providedSecret = req.headers.get("x-internal-cron-secret");

    if (!(internalSecret && providedSecret && providedSecret === internalSecret)) {
      await requireAdmin();
    }

    const result = await syncProcessingTopUpGhOrders();
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
