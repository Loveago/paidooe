import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";

const bulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
  action: z.enum(["SUSPEND", "REACTIVATE", "REMOVE"]),
});

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const { ids, action } = bulkSchema.parse(body);

    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) {
      return apiError(400, "No storefronts selected");
    }

    let count = 0;
    if (action === "SUSPEND") {
      const res = await prisma.storefront.updateMany({
        where: { id: { in: uniqueIds } },
        data: { status: "SUSPENDED" },
      });
      count = res.count;
    } else if (action === "REACTIVATE") {
      const res = await prisma.storefront.updateMany({
        where: { id: { in: uniqueIds } },
        data: { status: "ENABLED", rejectionNote: null },
      });
      count = res.count;
    } else {
      const res = await prisma.storefront.deleteMany({
        where: { id: { in: uniqueIds } },
      });
      count = res.count;
    }

    await recordAudit({
      userId: admin.id,
      actorLabel: admin.email,
      action: `storefront.bulk_${action.toLowerCase()}`,
      target: `storefronts:${count}`,
      newValue: JSON.stringify({ action, count, ids: uniqueIds.slice(0, 50) }),
    }).catch(() => {});

    return NextResponse.json({ ok: true, action, count });
  } catch (err) {
    return handleRouteError(err);
  }
}
