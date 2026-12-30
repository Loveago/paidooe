import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { isPhoneBlacklisted, normalizeBlacklistPhone } from "@/lib/blacklist";
import { getNetworkFromGhanaPhone } from "@/lib/phone-utils";
import { dispatchOrder } from "@/lib/provider-apis/router";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));

    const rawCode = String(body?.code || "").trim().toUpperCase().replace(/\s+/g, "");
    const rawPhone = String(body?.phoneNumber || "").trim();
    const normPhone = normalizeBlacklistPhone(rawPhone);

    if (!rawCode || rawCode.length < 6) {
      return apiError(400, "Enter a valid Free Data code.");
    }
    if (!/^0\d{9}$/.test(normPhone)) {
      return apiError(400, "Enter a valid 10-digit Ghana phone number (e.g. 0241234567).");
    }

    const blacklistCheck = await isPhoneBlacklisted(normPhone);
    if (blacklistCheck.blocked) {
      return apiError(403, `This number (${normPhone}) is blocked from receiving data bundles.`);
    }

    let network = String(body?.network || "").trim().toUpperCase();
    if (!["MTN", "TELECEL", "AIRTELTIGO"].includes(network)) {
      const detected = getNetworkFromGhanaPhone(normPhone);
      if (detected && ["MTN", "TELECEL", "AIRTELTIGO"].includes(detected)) {
        network = detected;
      } else {
        return apiError(400, "Select a valid network (MTN, TELECEL, or AIRTELTIGO).");
      }
    }

    let redeemedResult: { orderId: number; gbAmount: number; network: string; phoneNumber: string };

    try {
      redeemedResult = await prisma.$transaction(async (tx) => {
        const existing = await tx.freeDataCode.findUnique({
          where: { code: rawCode },
        });

        if (!existing) {
          throw new Error("INVALID_CODE");
        }
        if (existing.status === "REDEEMED") {
          throw new Error("ALREADY_REDEEMED");
        }
        if (existing.status !== "ACTIVE") {
          throw new Error("CODE_DISABLED");
        }
        if (existing.expiresAt && existing.expiresAt <= new Date()) {
          throw new Error("CODE_EXPIRED");
        }

        // Atomic single-use claim — prevents any concurrent double-redemption exploit
        const claimed = await tx.freeDataCode.updateMany({
          where: { id: existing.id, status: "ACTIVE" },
          data: {
            status: "REDEEMED",
            redeemedById: user.id,
            redeemedPhone: normPhone,
            redeemedNet: network,
            redeemedAt: new Date(),
          },
        });
        if (claimed.count !== 1) {
          throw new Error("ALREADY_REDEEMED");
        }

        const pkg = await tx.dataPackage.findFirst({
          where: { network, gbAmount: existing.gbAmount, active: true },
          select: { id: true },
        });

        const order = await tx.order.create({
          data: {
            userId: user.id,
            packageId: pkg?.id ?? null,
            phoneNumber: normPhone,
            network,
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
            note: `Redeemed Free Data code ${existing.code} (${existing.gbAmount} GB ${network})`,
            changedBy: user.name || user.email || "User",
          },
        });

        await tx.freeDataCode.update({
          where: { id: existing.id },
          data: { orderId: order.id },
        });

        return {
          orderId: order.id,
          gbAmount: existing.gbAmount,
          network,
          phoneNumber: normPhone,
        };
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "INVALID_CODE") {
          return apiError(404, "Free Data code not found. Check the code and try again.");
        }
        if (err.message === "ALREADY_REDEEMED") {
          return apiError(409, "This Free Data code has already been redeemed.");
        }
        if (err.message === "CODE_DISABLED") {
          return apiError(403, "This Free Data code has been disabled.");
        }
        if (err.message === "CODE_EXPIRED") {
          return apiError(410, "This Free Data code has expired.");
        }
      }
      throw err;
    }

    // Dispatch order asynchronously in the background via normal provider router
    void dispatchOrder(redeemedResult.orderId).catch((err) => {
      console.error(`Free data dispatch failed for order #${redeemedResult.orderId}:`, err);
    });

    return NextResponse.json({
      success: true,
      ...redeemedResult,
      message: `Success! ${redeemedResult.gbAmount} GB ${redeemedResult.network} order (#${redeemedResult.orderId}) placed for ${redeemedResult.phoneNumber}.`,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
