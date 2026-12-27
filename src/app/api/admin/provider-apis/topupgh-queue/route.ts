import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isOrderAdminLocked, isProviderFailedHeld } from "@/lib/orders";
import {
  getProviderRoutingConfig,
  getProviderForNetwork,
  isTopUpGhActive,
  flushDueTopUpGhOrders,
} from "@/lib/provider-apis/router";
import { handleRouteError } from "@/lib/api-helpers";

export async function GET() {
  try {
    await requireAdmin();
    const config = await getProviderRoutingConfig();
    const routesUseTopUpGh = Object.values(config.networkRoutes).includes("TOPUPGH");
    const active = config.enabled && (isTopUpGhActive(config.topupgh) || routesUseTopUpGh);
    const dispatchDelayMinutes = config.topupgh.dispatchDelayMinutes ?? 5;

    if (!active) {
      return NextResponse.json({
        active: false,
        count: 0,
        dispatchDelayMinutes,
        oldestOrderAt: null,
        nextDispatchAt: null,
        dueNow: false,
        orders: [],
      });
    }

    const candidates = await prisma.order.findMany({
      where: {
        status: "PENDING",
        isSandbox: false,
        providerReference: null,
      },
      include: { dataPackage: true },
      orderBy: { createdAt: "asc" },
      take: 300,
    });

    const queued: Array<{
      id: number;
      phoneNumber: string;
      network: string;
      gbAmount: number;
      createdAt: Date;
    }> = [];

    for (const c of candidates) {
      if (isProviderFailedHeld(c.failureReason)) continue;
      if (await isOrderAdminLocked(c.id)) continue;
      const p = await getProviderForNetwork(
        c.network,
        c.dataPackage?.name || c.dataPackage?.description
      );
      if (p === "TOPUPGH") {
        queued.push({
          id: c.id,
          phoneNumber: c.phoneNumber,
          network: c.network,
          gbAmount: c.gbAmount,
          createdAt: c.createdAt,
        });
      }
    }

    const oldest = queued[0]?.createdAt ?? null;
    const nextDispatchMs = oldest ? oldest.getTime() + dispatchDelayMinutes * 60_000 : null;
    const dueNow =
      queued.length > 0 &&
      (dispatchDelayMinutes <= 0 || (nextDispatchMs !== null && Date.now() >= nextDispatchMs));

    return NextResponse.json({
      active: true,
      count: queued.length,
      dispatchDelayMinutes,
      oldestOrderAt: oldest ? oldest.toISOString() : null,
      nextDispatchAt: nextDispatchMs ? new Date(nextDispatchMs).toISOString() : null,
      dueNow,
      orders: queued.slice(0, 20),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const internalSecret = process.env.INTERNAL_CRON_SECRET;
    const providedSecret = req.headers.get("x-internal-cron-secret");

    if (!(internalSecret && providedSecret && providedSecret === internalSecret)) {
      await requireAdmin();
    }

    const result = await flushDueTopUpGhOrders();
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
