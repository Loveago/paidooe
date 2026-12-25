import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  getNetworkAvailabilityMap,
  normalizeNetworkKey,
  setNetworkEnabled,
} from "@/lib/network-availability";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  network: z.string().min(1),
  enabled: z.boolean(),
});

export async function GET() {
  try {
    await requireAdmin();
    const networks = await getNetworkAvailabilityMap();
    return NextResponse.json({ networks }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const { network, enabled } = patchSchema.parse(body);
    const key = normalizeNetworkKey(network);
    const networks = await setNetworkEnabled(key, enabled);

    await recordAudit({
      userId: admin.id,
      actorLabel: admin.email,
      action: "settings.network_toggle",
      target: `network:${key}`,
      newValue: JSON.stringify({ network: key, enabled }),
    }).catch(() => {});

    return NextResponse.json({ networks });
  } catch (err) {
    return handleRouteError(err);
  }
}
