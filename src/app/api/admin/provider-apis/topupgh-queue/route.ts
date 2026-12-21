import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getProviderRoutingConfig,
  getProviderForNetwork,
  isTopUpGhActive,
} from "@/lib/provider-apis/router";
import { handleRouteError } from "@/lib/api-helpers";

const MIN_BATCH_SIZE = 5;

export async function GET() {
  try {
    await requireAdmin();
    const config = await getProviderRoutingConfig();
    const routesUseTopUpGh = Object.values(config.networkRoutes).includes("TOPUPGH");
    const active = config.enabled && (isTopUpGhActive(config.topupgh) || routesUseTopUpGh);

    if (!active) {
      return NextResponse.json({
        active: false,
        count: 0,
        minBatchSize: MIN_BATCH_SIZE,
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

    return NextResponse.json({
      active: true,
      count: queued.length,
      minBatchSize: MIN_BATCH_SIZE,
      orders: queued.slice(0, 20),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
