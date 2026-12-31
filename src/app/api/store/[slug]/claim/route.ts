import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { isPhoneBlacklistedForStorefront, normalizeBlacklistPhone } from "@/lib/blacklist";
import { dispatchOrder } from "@/lib/provider-apis/router";
import { getStorefrontSpinConfig } from "@/lib/free-data";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ip = await getClientIp();
    const rl = rateLimit(`store-claim:${slug}:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Too many claim attempts. Please wait a minute and try again.");
    }

    const body = await request.json().catch(() => ({}));
    const rawCode = String(body?.code || "").trim().toUpperCase().replace(/\s+/g, "");
    const normPhone = normalizeBlacklistPhone(String(body?.phoneNumber || "").trim());

    if (!rawCode || rawCode.length < 6) {
      return apiError(400, "Enter a valid Free Claim code.");
    }
    if (!/^0\d{9}$/.test(normPhone)) {
      return apiError(400, "Enter a valid 10-digit Ghana MTN phone number (e.g. 0241234567).");
    }

    const storefront = await prisma.storefront.findUnique({
      where: { slug },
      select: { id: true, name: true, userId: true, status: true, isActive: true },
    });
    if (!storefront || storefront.status !== "ENABLED") {
      return apiError(404, "Storefront not found.");
    }

    const spinCfg = await getStorefrontSpinConfig(storefront.id);
    if (!spinCfg.enabled && !spinCfg.distributeEnabled) {
      return apiError(403, "Free Claim is not currently enabled for this store.");
    }

    // Dual blacklist check: global admin blacklist + this storefront's own blacklist
    const blacklistCheck = await isPhoneBlacklistedForStorefront(storefront.id, normPhone);
    if (blacklistCheck.blocked) {
      return apiError(403, `This number (${normPhone}) is blocked from receiving data bundles.`);
    }

    let claimedResult: { orderId: number; gbAmount: number; phoneNumber: string };

    try {
      claimedResult = await prisma.$transaction(async (tx) => {
        const existing = await tx.freeDataCode.findUnique({
          where: { code: rawCode },
        });

        if (!existing) {
          throw new Error("INVALID_CODE");
        }
        // Strictly lock store-won codes to this exact storefront!
        if (existing.storefrontId !== storefront.id) {
          throw new Error("WRONG_STORE");
        }
        if (existing.status === "REDEEMED") {
          throw new Error("ALREADY_REDEEMED");
        }
        if (existing.status !== "ACTIVE") {
          throw new Error("CODE_DISABLED");
        }
        if (existing.expiresAt && existing.expiresAt <= new Date()) {
          // Return expired reserved unit back to agent's wheel pool cleanly
          await tx.storefrontSpinStock.updateMany({
            where: {
              storefrontId: storefront.id,
              gbAmount: existing.gbAmount,
              reserved: { gt: 0 },
            },
            data: {
              reserved: { decrement: 1 },
              remaining: { increment: 1 },
            },
          });
          await tx.freeDataCode.update({
            where: { id: existing.id },
            data: { status: "DISABLED" },
          });
          throw new Error("CODE_EXPIRED");
        }

        // 1. Atomic single-use claim — blocks double-click / replay attacks
        const claimed = await tx.freeDataCode.updateMany({
          where: {
            id: existing.id,
            storefrontId: storefront.id,
            status: "ACTIVE",
          },
          data: {
            status: "REDEEMED",
            redeemedPhone: normPhone,
            redeemedNet: "MTN",
            redeemedAt: new Date(),
          },
        });
        if (claimed.count !== 1) {
          throw new Error("ALREADY_REDEEMED");
        }

        // 2. Atomic pool settlement: reserved -> claimed (strictly backed by agent's prepaid stock!)
        const settled = await tx.storefrontSpinStock.updateMany({
          where: {
            storefrontId: storefront.id,
            gbAmount: existing.gbAmount,
            reserved: { gt: 0 },
          },
          data: {
            reserved: { decrement: 1 },
            claimed: { increment: 1 },
          },
        });
        if (settled.count !== 1) {
          throw new Error("POOL_UNAVAILABLE");
        }

        const pkg = await tx.dataPackage.findFirst({
          where: { network: "MTN", gbAmount: existing.gbAmount, active: true },
          select: { id: true },
        });

        // 3. Create MTN order under the agent's storefront owner (admin never fronts a pesewa)
        const order = await tx.order.create({
          data: {
            userId: storefront.userId,
            packageId: pkg?.id ?? null,
            phoneNumber: normPhone,
            network: "MTN",
            gbAmount: existing.gbAmount,
            amount: 0,
            status: "PENDING",
            source: "FREE_DATA",
            isSandbox: false,
          },
          select: { id: true },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status: "PENDING",
            note: `Storefront Free Claim (${storefront.name}) · code ${existing.code} (${existing.gbAmount} GB MTN)`,
            changedBy: "Storefront Free Claim",
          },
        });

        await tx.freeDataCode.update({
          where: { id: existing.id },
          data: { orderId: order.id },
        });

        return {
          orderId: order.id,
          gbAmount: existing.gbAmount,
          phoneNumber: normPhone,
        };
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "INVALID_CODE") {
          return apiError(404, "Claim code not found. Double-check your code and try again.");
        }
        if (err.message === "WRONG_STORE") {
          return apiError(403, "This code does not belong to this store.");
        }
        if (err.message === "ALREADY_REDEEMED") {
          return apiError(409, "This claim code has already been used.");
        }
        if (err.message === "CODE_DISABLED") {
          return apiError(403, "This claim code is no longer active.");
        }
        if (err.message === "CODE_EXPIRED") {
          return apiError(410, "This claim code has expired.");
        }
        if (err.message === "POOL_UNAVAILABLE") {
          return apiError(409, "Unable to settle prize stock for this code. Contact the store owner.");
        }
      }
      throw err;
    }

    // Dispatch MTN bundle asynchronously via standard provider router
    void dispatchOrder(claimedResult.orderId).catch((err) => {
      console.error(`Storefront free claim dispatch failed for order #${claimedResult.orderId}:`, err);
    });

    return NextResponse.json({
      success: true,
      ...claimedResult,
      message: `Claim successful! ${claimedResult.gbAmount} GB MTN bundle (#${claimedResult.orderId}) is being sent to ${claimedResult.phoneNumber}.`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
