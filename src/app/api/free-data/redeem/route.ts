import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { isPhoneBlacklisted, normalizeBlacklistPhone } from "@/lib/blacklist";
import { getNetworkFromGhanaPhone } from "@/lib/phone-utils";
import { dispatchOrder } from "@/lib/provider-apis/router";
import {
  claimWindowLabel,
  claimWindowSince,
  getFreeDataClaimRule,
  isFreeDataRedeemEnabled,
} from "@/lib/free-data";

export async function GET() {
  try {
    const user = await requireUser();
    const [enabled, claimRule, dbUser] = await Promise.all([
      isFreeDataRedeemEnabled(),
      getFreeDataClaimRule(),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { referredById: true },
      }),
    ]);
    const isSubAgent = Boolean(dbUser?.referredById);
    let qualifyingOrders = 0;
    if (claimRule.enabled) {
      const since = claimWindowSince(claimRule.window);
      qualifyingOrders = await prisma.order.count({
        where: {
          userId: user.id,
          source: { not: "FREE_DATA" },
          isSandbox: false,
          status: { notIn: ["FAILED", "CANCELLED", "REFUNDED", "AWAITING_PAYMENT"] },
          ...(since ? { createdAt: { gte: since } } : {}),
        },
      });
    }
    return NextResponse.json({
      enabled,
      isSubAgent,
      adminCodesAllowed: !isSubAgent,
      claimRule,
      qualifyingOrders,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const redeemEnabled = await isFreeDataRedeemEnabled();
    if (!redeemEnabled) {
      return apiError(403, "Free Data redemption is currently turned off by the administrator.");
    }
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

    // Free Data codes (Spin & Win and Admin-generated) are strictly for MTN only
    const requestedNet = String(body?.network || "MTN").trim().toUpperCase();
    if (requestedNet && requestedNet !== "MTN") {
      return apiError(400, "Free Data codes can only be redeemed on MTN numbers.");
    }
    const network = "MTN";

    let redeemedResult: { orderId: number; gbAmount: number; network: string; phoneNumber: string };

    try {
      redeemedResult = await prisma.$transaction(async (tx) => {
        const existing = await tx.freeDataCode.findUnique({
          where: { code: rawCode },
        });

        if (!existing) {
          throw new Error("INVALID_CODE");
        }
        // Storefront-scoped codes can only be claimed on their own store's Free Claim tab
        if (existing.storefrontId) {
          throw new Error("STORE_ONLY_CODE");
        }
        // Admin free data codes are not available to sub-agents
        if (existing.source === "ADMIN") {
          const dbUser = await tx.user.findUnique({
            where: { id: user.id },
            select: { referredById: true },
          });
          if (dbUser?.referredById) {
            throw new Error("ADMIN_CODES_RESTRICTED");
          }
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

        // Enforce admin-configured minimum order condition before claiming the code
        const claimRule = await getFreeDataClaimRule();
        const ruleApplies =
          claimRule.enabled &&
          (claimRule.appliesTo === "ALL_CODES" || existing.source === "ADMIN");
        if (ruleApplies) {
          const since = claimWindowSince(claimRule.window);
          const qualifyingOrders = await tx.order.count({
            where: {
              userId: user.id,
              source: { not: "FREE_DATA" },
              isSandbox: false,
              status: { notIn: ["FAILED", "CANCELLED", "REFUNDED", "AWAITING_PAYMENT"] },
              ...(since ? { createdAt: { gte: since } } : {}),
            },
          });
          if (qualifyingOrders < claimRule.minOrders) {
            const winText = claimWindowLabel(claimRule.window);
            const suffix = winText ? ` ${winText}` : "";
            const err = new Error(
              `You need at least ${claimRule.minOrders} order${claimRule.minOrders === 1 ? "" : "s"}${suffix} to redeem this Free Data code. You currently have ${qualifyingOrders}.`
            );
            err.name = "CLAIM_RULE_NOT_MET";
            throw err;
          }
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
        if (err.message === "STORE_ONLY_CODE") {
          return apiError(403, "This code can only be redeemed on the storefront's Free Claim tab.");
        }
        if (err.message === "ADMIN_CODES_RESTRICTED") {
          return apiError(403, "Free Data promo codes are not available for sub-agent accounts.");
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
        if (err.name === "CLAIM_RULE_NOT_MET") {
          return apiError(403, err.message);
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
