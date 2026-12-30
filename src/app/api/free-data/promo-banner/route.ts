import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { isFreeDataRedeemEnabled, getPromoBannerConfig } from "@/lib/free-data";

export async function GET() {
  try {
    const user = await requireUser();
    const enabled = await isFreeDataRedeemEnabled();
    if (!enabled) {
      return NextResponse.json({ visible: false });
    }

    const config = await getPromoBannerConfig();
    const start = new Date();
    start.setUTCHours(config.windowStartHour, 0, 0, 0);
    const end = new Date();
    if (config.windowEndHour >= 24) {
      end.setUTCHours(23, 59, 59, 999);
    } else {
      end.setUTCHours(config.windowEndHour, 0, 0, 0);
    }

    const ordersCount = await prisma.order.count({
      where: {
        userId: user.id,
        isSandbox: false,
        status: { notIn: ["CANCELLED", "REFUNDED", "FAILED_REFUNDED"] },
        createdAt: { gte: start, lte: end },
      },
    });

    const remaining = Math.max(0, config.requiredOrders - ordersCount);
    const progressPct = Math.min(100, Math.round((ordersCount / config.requiredOrders) * 100));

    return NextResponse.json({
      visible: true,
      config,
      ordersCount,
      remaining,
      qualified: ordersCount >= config.requiredOrders,
      progressPct,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
