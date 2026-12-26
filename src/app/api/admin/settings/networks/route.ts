import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  getNetworkAvailabilityState,
  normalizeNetworkKey,
  setNetworkEnabled,
} from "@/lib/network-availability";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  network: z.string().min(1),
  enabled: z.boolean(),
  reason: z.string().trim().max(240).optional().nullable(),
});

export async function GET() {
  try {
    await requireAdmin();
    const { networks, reasons } = await getNetworkAvailabilityState();
    return NextResponse.json(
      { networks, reasons },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const { network, enabled, reason } = patchSchema.parse(body);
    const key = normalizeNetworkKey(network);
    const { networks, reasons } = await setNetworkEnabled(key, enabled, reason);

    await recordAudit({
      userId: admin.id,
      actorLabel: admin.email,
      action: "settings.network_toggle",
      target: `network:${key}`,
      newValue: JSON.stringify({
        network: key,
        enabled,
        reason: enabled ? null : reasons[key] ?? null,
      }),
    }).catch(() => {});

    return NextResponse.json({ networks, reasons });
  } catch (err) {
    return handleRouteError(err);
  }
}
