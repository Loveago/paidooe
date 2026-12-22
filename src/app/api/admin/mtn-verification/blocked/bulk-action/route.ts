import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { promoteBlockedToAccepted } from "@/lib/mtn-verification";
import { recordAudit } from "@/lib/audit";
import { handleRouteError, apiError } from "@/lib/api-helpers";

/**
 * Bulk verify (move to Accepted) or remove selected rows from BlockedMtnNumber.
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body?.blockedIds) ? body.blockedIds : [];
    const blockedIds = Array.from(
      new Set(rawIds.filter((v: unknown): v is string => typeof v === "string" && v.trim().length > 0))
    ) as string[];
    const action = typeof body?.action === "string" ? body.action.toUpperCase() : "";

    if (blockedIds.length === 0) {
      return apiError(400, "Select at least one blocked number.");
    }

    if (action === "REMOVE" || action === "DELETE") {
      const res = await prisma.blockedMtnNumber.deleteMany({
        where: { id: { in: blockedIds } },
      });

      await recordAudit({
        actorLabel: admin.email,
        action: "ADMIN_BULK_REMOVED_BLOCKED_MTN_NUMBERS",
        target: `blocked:${res.count}`,
      });

      return NextResponse.json({ success: true, action: "REMOVE", count: res.count });
    }

    if (action === "VERIFY" || action === "ADD_ACCEPTED") {
      let verified = 0;
      let failed = 0;
      for (const id of blockedIds) {
        try {
          await promoteBlockedToAccepted(id, admin.email);
          verified += 1;
        } catch {
          failed += 1;
        }
      }

      await recordAudit({
        actorLabel: admin.email,
        action: "ADMIN_BULK_VERIFIED_BLOCKED_MTN_NUMBERS",
        target: `blocked:${verified}`,
      });

      return NextResponse.json({ success: true, action: "VERIFY", verified, failed });
    }

    return apiError(400, "Invalid bulk action. Use VERIFY or REMOVE.");
  } catch (err) {
    return handleRouteError(err);
  }
}
