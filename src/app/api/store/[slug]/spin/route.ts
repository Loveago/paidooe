import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import {
  generateFreeDataCode,
  getStorefrontSpinConfig,
  rollSpinOutcome,
  todaySpinDateUTC,
} from "@/lib/free-data";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email || "").trim().toLowerCase();
    const action = String(body?.action || "check");

    if (!email || !email.includes("@")) {
      return apiError(400, "Enter the email address you used to purchase.");
    }

    const storefront = await prisma.storefront.findUnique({
      where: { slug },
      select: { id: true, name: true, status: true },
    });
    if (!storefront || storefront.status !== "ENABLED") {
      return apiError(404, "Storefront not found.");
    }

    const config = await getStorefrontSpinConfig(storefront.id);
    if (!config.enabled) {
      return NextResponse.json({
        enabled: false,
        qualified: false,
        message: "Post-purchase Spin & Win is not enabled for this store.",
      });
    }

    const since =
      config.ruleMode === "PERIOD_COUNT"
        ? new Date(Date.now() - config.windowDays * 24 * 60 * 60 * 1000)
        : undefined;

    const ordersCount = await prisma.storefrontOrder.count({
      where: {
        storefrontId: storefront.id,
        customerEmail: { equals: email, mode: "insensitive" },
        paidAt: { not: null },
        ...(since ? { paidAt: { gte: since } } : {}),
      },
    });

    const spinKeyDate = `sf:${storefront.id}:${todaySpinDateUTC()}`;
    const spinUserKey = `email:${email}`;

    const alreadySpunToday = await prisma.spinAttempt.findUnique({
      where: { userId_spinDate: { userId: spinUserKey, spinDate: spinKeyDate } },
    });

    const qualified =
      !alreadySpunToday &&
      (config.ruleMode === "EVERY_N_ORDERS"
        ? ordersCount > 0 && ordersCount % config.requiredOrders === 0
        : ordersCount >= config.requiredOrders);

    if (action === "check") {
      const remaining =
        config.ruleMode === "EVERY_N_ORDERS"
          ? ordersCount === 0
            ? config.requiredOrders
            : config.requiredOrders - (ordersCount % config.requiredOrders)
          : Math.max(0, config.requiredOrders - ordersCount);
      return NextResponse.json({
        enabled: true,
        qualified,
        alreadySpunToday: Boolean(alreadySpunToday),
        ordersCount,
        requiredOrders: config.requiredOrders,
        ruleMode: config.ruleMode,
        windowDays: config.windowDays,
        remaining: qualified ? 0 : remaining,
      });
    }

    if (action === "spin") {
      if (alreadySpunToday) {
        return apiError(429, "You already used your Spin & Win on this store today.");
      }
      if (!qualified) {
        return apiError(
          403,
          `You have ${ordersCount} qualifying order(s). Buy ${config.requiredOrders} to unlock Spin & Win.`
        );
      }

      const rolled = rollSpinOutcome();
      let generatedCode: string | null = null;
      if (rolled.gbWon > 0) {
        for (let i = 0; i < 6 && !generatedCode; i++) {
          const candidate = generateFreeDataCode(rolled.gbWon);
          const exists = await prisma.freeDataCode.findUnique({
            where: { code: candidate },
            select: { id: true },
          });
          if (!exists) generatedCode = candidate;
        }
      }

      try {
        await prisma.$transaction(async (tx) => {
          if (generatedCode) {
            await tx.freeDataCode.create({
              data: {
                code: generatedCode,
                gbAmount: rolled.gbWon,
                source: "STORE_SPIN",
                status: "ACTIVE",
                note: `Won on ${storefront.name} by ${email}`,
                expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
              },
            });
          }
          await tx.spinAttempt.create({
            data: {
              userId: spinUserKey,
              spinDate: spinKeyDate,
              outcome: rolled.outcome,
              gbWon: rolled.gbWon,
              code: generatedCode,
            },
          });
        });
      } catch (err: any) {
        if (err?.code === "P2002") {
          return apiError(429, "You already spun today on this store.");
        }
        throw err;
      }

      return NextResponse.json({
        success: true,
        outcome: rolled.outcome,
        gbWon: rolled.gbWon,
        code: generatedCode,
      });
    }

    return apiError(400, "Unknown action.");
  } catch (err) {
    return handleRouteError(err);
  }
}
