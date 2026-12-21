import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { processNextTopUpGhBulkCheckBatch } from "@/lib/topupgh-bulk-check";

/**
 * Triggers one rate-limited batch (up to 500 numbers) of an active RUNNING job.
 * Safe to call repeatedly from the admin UI auto-runner OR from a VPS cron job
 * (using x-internal-cron-secret matching INTERNAL_CRON_SECRET env var).
 */
export async function POST(req: NextRequest) {
  try {
    const internalSecret = process.env.INTERNAL_CRON_SECRET;
    const providedSecret = req.headers.get("x-internal-cron-secret");

    if (!(internalSecret && providedSecret && providedSecret === internalSecret)) {
      await requireAdmin();
    }

    const body = await req.json().catch(() => ({}));
    const jobId = typeof body?.jobId === "string" ? body.jobId : undefined;

    const result = await processNextTopUpGhBulkCheckBatch(jobId);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
