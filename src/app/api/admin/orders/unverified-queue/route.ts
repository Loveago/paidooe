import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { isOrderAdminLocked } from "@/lib/orders";
import {
  TSK_UNVERIFIED_QUEUE_TAG,
  TSK_UNVERIFIED_QUEUE_THRESHOLD,
  flushTskUnverifiedFallbackQueue,
  getProviderRoutingConfig,
  isTopUpGhActive,
  isTskUnverifiedAutoQueueEnabled,
  setTskUnverifiedAutoQueueEnabled,
} from "@/lib/provider-apis/router";

export async function GET() {
  try {
    await requireAdmin();
    const [config, autoQueueEnabled] = await Promise.all([
      getProviderRoutingConfig(),
      isTskUnverifiedAutoQueueEnabled(),
    ]);
    const topupghActive = config.enabled && isTopUpGhActive(config.topupgh);
    const tskVerificationEnabled = Boolean(config.tskconnect.numberVerificationEnabled);

    const candidates = await prisma.order.findMany({
      where: {
        status: "PENDING",
        isSandbox: false,
        providerReference: null,
        failureReason: { startsWith: TSK_UNVERIFIED_QUEUE_TAG },
      },
      include: {
        user: {
          select: { id: true, name: true, username: true, email: true },
        },
        dataPackage: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 300,
    });

    const orders = [];
    for (const c of candidates) {
      const adminLocked = await isOrderAdminLocked(c.id);
      if (adminLocked) continue;
      orders.push({
        id: c.id,
        phoneNumber: c.phoneNumber,
        network: c.network,
        gbAmount: c.gbAmount,
        amount: Number(c.amount),
        packageName: c.dataPackage?.name ?? null,
        reason: (c.failureReason || "").replace(TSK_UNVERIFIED_QUEUE_TAG, "").trim(),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
        user: c.user,
      });
    }

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      recentLogs,
      sentTotal,
      failedTotal,
      unverifiedFailedTotal,
      sentToday,
      failedToday,
      unverifiedFailedToday,
    ] = await Promise.all([
      prisma.orderApiLog.findMany({
        where: {
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          orderId: true,
          providerReference: true,
          statusCode: true,
          success: true,
          errorMessage: true,
          createdAt: true,
          order: {
            select: {
              phoneNumber: true,
              network: true,
              gbAmount: true,
              status: true,
            },
          },
        },
      }),
      prisma.orderApiLog.count({
        where: { provider: "TOPUPGH", action: "SUBMIT_ORDER", success: true },
      }),
      prisma.orderApiLog.count({
        where: { provider: "TOPUPGH", action: "SUBMIT_ORDER", success: false },
      }),
      prisma.orderApiLog.count({
        where: {
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          success: false,
          OR: [
            { errorMessage: { contains: "unverified", mode: "insensitive" } },
            { errorMessage: { contains: "not allowed", mode: "insensitive" } },
            { errorMessage: { contains: "not verified", mode: "insensitive" } },
          ],
        },
      }),
      prisma.orderApiLog.count({
        where: {
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          success: true,
          createdAt: { gte: startOfToday },
        },
      }),
      prisma.orderApiLog.count({
        where: {
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          success: false,
          createdAt: { gte: startOfToday },
        },
      }),
      prisma.orderApiLog.count({
        where: {
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          success: false,
          createdAt: { gte: startOfToday },
          OR: [
            { errorMessage: { contains: "unverified", mode: "insensitive" } },
            { errorMessage: { contains: "not allowed", mode: "insensitive" } },
            { errorMessage: { contains: "not verified", mode: "insensitive" } },
          ],
        },
      }),
    ]);

    // Summarize the latest dispatch batch (within 10s of the most recent TopUpGH submit log)
    let lastBatch: {
      at: string;
      reference: string | null;
      total: number;
      sent: number;
      failed: number;
      unverifiedFailed: number;
    } | null = null;

    if (recentLogs.length > 0) {
      const latestMs = recentLogs[0].createdAt.getTime();
      const batchLogs = recentLogs.filter((l) => latestMs - l.createdAt.getTime() <= 15_000);
      const refLog = batchLogs.find((l) => l.providerReference);
      const sent = batchLogs.filter((l) => l.success).length;
      const failedLogs = batchLogs.filter((l) => !l.success);
      const unverifiedFailed = failedLogs.filter((l) => {
        const msg = (l.errorMessage || "").toLowerCase();
        return msg.includes("unverified") || msg.includes("not allowed") || msg.includes("not verified");
      }).length;
      lastBatch = {
        at: recentLogs[0].createdAt.toISOString(),
        reference: refLog?.providerReference ?? null,
        total: batchLogs.length,
        sent,
        failed: failedLogs.length,
        unverifiedFailed,
      };
    }

    return NextResponse.json({
      count: orders.length,
      threshold: TSK_UNVERIFIED_QUEUE_THRESHOLD,
      readyToFlush: orders.length >= TSK_UNVERIFIED_QUEUE_THRESHOLD,
      autoQueueEnabled,
      topupghActive,
      tskVerificationEnabled,
      orders,
      stats: {
        sentToday,
        failedToday,
        unverifiedFailedToday,
        sentTotal,
        failedTotal,
        unverifiedFailedTotal,
        lastBatch,
      },
      recentDispatches: recentLogs.map((l) => ({
        id: l.id,
        orderId: l.orderId,
        providerReference: l.providerReference,
        statusCode: l.statusCode,
        success: l.success,
        errorMessage: l.errorMessage,
        createdAt: l.createdAt.toISOString(),
        phoneNumber: l.order?.phoneNumber ?? null,
        network: l.order?.network ?? null,
        gbAmount: l.order?.gbAmount ?? null,
        orderStatus: l.order?.status ?? null,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "flush");

    if (action === "toggle_auto_queue") {
      const enabled = Boolean(body?.enabled);
      await setTskUnverifiedAutoQueueEnabled(enabled);
      return NextResponse.json({
        success: true,
        autoQueueEnabled: enabled,
        message: enabled
          ? "Auto-queue turned ON. Unverified TSK rejections will queue and auto-send to TopUpGH at 5 orders."
          : "Auto-queue turned OFF. Unverified TSK rejections will be held on manual PENDING for export.",
      });
    }

    if (action === "flush") {
      const force = Boolean(body?.force);
      const result = await flushTskUnverifiedFallbackQueue({
        force,
        trigger: force ? "admin_force_flush" : "admin_flush",
      });
      return NextResponse.json(result);
    }

    if (action === "remove") {
      const orderIds: number[] = Array.isArray(body?.orderIds)
        ? body.orderIds.map((id: unknown) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0)
        : [];
      if (orderIds.length === 0) {
        return NextResponse.json({ error: "No valid orderIds provided." }, { status: 400 });
      }

      const actorLabel = admin.name || admin.email || "Admin";
      const targetOrders = await prisma.order.findMany({
        where: {
          id: { in: orderIds },
          status: "PENDING",
          providerReference: null,
          failureReason: { startsWith: TSK_UNVERIFIED_QUEUE_TAG },
        },
        select: { id: true, status: true },
      });

      let removed = 0;
      for (const o of targetOrders) {
        await prisma.order.update({
          where: { id: o.id },
          data: {
            provider: "MANUAL",
            failureReason: "[Provider Failed] Removed from TSK Unverified -> TopUpGH Fallback Queue by admin.",
          },
        });
        await prisma.orderStatusHistory.create({
          data: {
            orderId: o.id,
            status: "PENDING",
            previousStatus: o.status,
            note: `Removed from TSK Unverified -> TopUpGH Fallback Queue by ${actorLabel}.`,
            changedBy: actorLabel,
          },
        });
        removed += 1;
      }

      return NextResponse.json({ success: true, removed });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return handleRouteError(err);
  }
}
