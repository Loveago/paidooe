import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import {
  getVerificationScanStatus,
  scanPendingVerificationRequests,
  setVerificationAutoScanEnabled,
} from "@/lib/verification-request-scanner";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const status = await getVerificationScanStatus();
    return NextResponse.json(status, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const enabled = Boolean(body?.enabled);
    await setVerificationAutoScanEnabled(enabled);
    const status = await getVerificationScanStatus();
    return NextResponse.json(status);
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * Triggers one scan batch (up to 500 pending verification requests).
 * - Internal worker calls pass x-internal-cron-secret and are rate-limited to max 2/min.
 * - Admin manual calls (Scan Now button) bypass the 30s/30m cooldown.
 */
export async function POST(req: NextRequest) {
  try {
    const internalSecret = process.env.INTERNAL_CRON_SECRET;
    const providedSecret = req.headers.get("x-internal-cron-secret");
    const isInternal = Boolean(
      internalSecret && providedSecret && providedSecret === internalSecret
    );

    if (!isInternal) {
      await requireAdmin();
    }

    const result = await scanPendingVerificationRequests({ force: !isInternal });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
