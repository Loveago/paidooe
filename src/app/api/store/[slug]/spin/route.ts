import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import { normalizeBlacklistPhone } from "@/lib/blacklist";
import {
  generateFreeDataCode,
  getStorefrontSpinConfig,
  isStorefrontSpinEnabled,
  todaySpinDateUTC,
} from "@/lib/free-data";
import {
  buildDynamicSpinWheel,
  getStorefrontSpinPricingConfig,
  rollDynamicStoreSpin,
} from "@/lib/storefront-spin";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email || "").trim().toLowerCase();
    const orderRef = String(body?.orderRef || "").trim();
    const action = String(body?.action || "check");

    if (!email || !email.includes("@")) {
      return apiError(400, "Enter the email address you used to purchase.");
    }

    const adminSpinEnabled = await isStorefrontSpinEnabled();
    if (!adminSpinEnabled) {
      return NextResponse.json({
        enabled: false,
        qualified: false,
        message: "Spin & Win is currently paused by administration.",
      });
    }

    const storefront = await prisma.storefront.findUnique({
      where: { slug },
      select: { id: true, name: true, status: true },
    });
    if (!storefront || storefront.status !== "ENABLED") {
      return apiError(404, "Storefront not found.");
    }

    const [config, pricing, stockRows] = await Promise.all([
      getStorefrontSpinConfig(storefront.id),
      getStorefrontSpinPricingConfig(),
      prisma.storefrontSpinStock.findMany({
        where: { storefrontId: storefront.id, remaining: { gt: 0 } },
        orderBy: { gbAmount: "asc" },
      }),
    ]);

    if (!config.enabled) {
      return NextResponse.json({
        enabled: false,
        qualified: false,
        message: "Post-purchase Spin & Win is not enabled for this store.",
      });
    }

    const hasStock = stockRows.some((s) => s.remaining > 0);
    const segments = buildDynamicSpinWheel(stockRows);

    let qualified = false;
    let alreadySpunToday = false;
    let ordersCount = 0;
    const todayUtc = todaySpinDateUTC();
    let spinKeyDate = `sf:${storefront.id}:${todayUtc}`;
    const spinUserKey = `email:${email}`;
    let phoneUserKey: string | null = null;
    let orderLockDate: string | null = null;
    let orderGbAmount = 0;

    if (config.ruleMode === "MIN_GB") {
      if (!orderRef) {
        return NextResponse.json({
          enabled: true,
          hasStock,
          qualified: false,
          ruleMode: "MIN_GB",
          minGbAmount: config.minGbAmount,
          segments,
        });
      }

      const ord = await prisma.storefrontOrder.findFirst({
        where: {
          storefrontId: storefront.id,
          paymentReference: orderRef,
          paidAt: { not: null },
        },
        select: {
          id: true,
          customerPhone: true,
          product: { select: { dataPackage: { select: { gbAmount: true } } } },
          underlyingOrder: { select: { gbAmount: true } },
        },
      });

      orderGbAmount = ord?.product?.dataPackage?.gbAmount ?? ord?.underlyingOrder?.gbAmount ?? 0;
      if (ord) {
        orderLockDate = `sf-ord:${ord.id}`;
        const normPhone = normalizeBlacklistPhone(ord.customerPhone || "");
        if (normPhone) {
          phoneUserKey = `phone:${normPhone}`;
        }

        // Strict Option 1: 1 spin per day per storefront per customer (locked by BOTH email AND phone)
        const lockChecks: Array<{ userId: string; spinDate: string }> = [
          { userId: spinUserKey, spinDate: spinKeyDate },
          { userId: spinUserKey, spinDate: orderLockDate },
        ];
        if (phoneUserKey) {
          lockChecks.push({ userId: phoneUserKey, spinDate: spinKeyDate });
        }

        const existingSpin = await prisma.spinAttempt.findFirst({
          where: { OR: lockChecks },
          select: { id: true },
        });
        alreadySpunToday = Boolean(existingSpin);
        qualified = hasStock && !alreadySpunToday && orderGbAmount >= config.minGbAmount;
      }

      if (action === "check") {
        return NextResponse.json({
          enabled: true,
          hasStock,
          qualified,
          alreadySpunToday,
          ruleMode: "MIN_GB",
          minGbAmount: config.minGbAmount,
          orderGbAmount,
          segments,
        });
      }
    } else {
      const since =
        config.ruleMode === "PERIOD_COUNT"
          ? new Date(Date.now() - config.windowDays * 24 * 60 * 60 * 1000)
          : undefined;

      ordersCount = await prisma.storefrontOrder.count({
        where: {
          storefrontId: storefront.id,
          customerEmail: { equals: email, mode: "insensitive" },
          paidAt: { not: null },
          ...(since ? { paidAt: { gte: since } } : {}),
        },
      });

      const existingSpin = await prisma.spinAttempt.findUnique({
        where: { userId_spinDate: { userId: spinUserKey, spinDate: spinKeyDate } },
      });
      alreadySpunToday = Boolean(existingSpin);

      qualified =
        hasStock &&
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
          hasStock,
          qualified,
          alreadySpunToday,
          ordersCount,
          requiredOrders: config.requiredOrders,
          ruleMode: config.ruleMode,
          windowDays: config.windowDays,
          remaining: qualified ? 0 : remaining,
          segments,
        });
      }
    }

    if (action === "spin") {
      if (!hasStock) {
        return apiError(409, "All Spin & Win prizes are currently out of stock. Check back soon!");
      }
      if (alreadySpunToday) {
        return apiError(429, "You already used your Spin & Win on this store today.");
      }
      if (!qualified) {
        return apiError(
          403,
          `You have ${ordersCount} qualifying order(s). Buy ${config.requiredOrders} to unlock Spin & Win.`
        );
      }

      const rolled = rollDynamicStoreSpin(stockRows, pricing.winChancePercent);
      let finalOutcome = rolled.outcome;
      let finalGbWon = rolled.gbWon;
      let generatedCode: string | null = null;

      try {
        await prisma.$transaction(async (tx) => {
          if (finalGbWon > 0) {
            // Atomic reserve: remaining - 1, reserved + 1 (prevents overselling under concurrency!)
            const reserved = await tx.storefrontSpinStock.updateMany({
              where: {
                storefrontId: storefront.id,
                gbAmount: finalGbWon,
                remaining: { gt: 0 },
              },
              data: {
                remaining: { decrement: 1 },
                reserved: { increment: 1 },
              },
            });

            if (reserved.count !== 1) {
              // Concurrent claim took the last unit -> safely degrade to NO_WIN (zero admin loss)
              finalOutcome = "NO_WIN";
              finalGbWon = 0;
            } else {
              for (let i = 0; i < 8 && !generatedCode; i++) {
                const candidate = generateFreeDataCode(finalGbWon);
                const exists = await tx.freeDataCode.findUnique({
                  where: { code: candidate },
                  select: { id: true },
                });
                if (!exists) generatedCode = candidate;
              }
              if (!generatedCode) {
                throw new Error("CODE_GEN_FAILED");
              }

              await tx.freeDataCode.create({
                data: {
                  code: generatedCode,
                  gbAmount: finalGbWon,
                  source: "STORE_SPIN",
                  status: "ACTIVE",
                  storefrontId: storefront.id,
                  note: `Won on ${storefront.name} by ${email}`,
                  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
              });
            }
          }

          await tx.spinAttempt.create({
            data: {
              userId: spinUserKey,
              spinDate: spinKeyDate,
              outcome: finalOutcome,
              gbWon: finalGbWon,
              code: generatedCode,
            },
          });

          // Enforce daily phone lock so switching emails cannot grant another spin today
          if (phoneUserKey) {
            await tx.spinAttempt.create({
              data: {
                userId: phoneUserKey,
                spinDate: spinKeyDate,
                outcome: "DAILY_PHONE_LOCK",
                gbWon: 0,
                code: null,
              },
            });
          }

          // Also lock this specific order reference
          if (orderLockDate) {
            await tx.spinAttempt.create({
              data: {
                userId: spinUserKey,
                spinDate: orderLockDate,
                outcome: "ORDER_LOCK",
                gbWon: 0,
                code: null,
              },
            });
          }
        });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === "P2002") {
          return apiError(429, "You already spun today on this store.");
        }
        throw err;
      }

      return NextResponse.json({
        success: true,
        outcome: finalOutcome,
        gbWon: finalGbWon,
        code: generatedCode,
        segmentIndex: finalGbWon === rolled.gbWon ? rolled.segmentIndex : 0,
        segments: rolled.segments,
      });
    }

    return apiError(400, "Unknown action.");
  } catch (err) {
    return handleRouteError(err);
  }
}
