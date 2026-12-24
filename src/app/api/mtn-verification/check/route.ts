import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import {
  isMtnVerificationEnabled,
  isMtnAllowUnverifiedSmallGbEnabled,
  getMtnAllowUnverifiedMaxGb,
  normalizeGhanaPhoneNumber,
  isValidGhanaPhoneNumber,
  recordUnverifiedMtnNumbersBatch,
} from "@/lib/mtn-verification";
import { z } from "zod";

const checkSchema = z.object({
  phoneNumbers: z.array(z.string()).min(1).max(500),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const { phoneNumbers } = checkSchema.parse(body);

    const [verificationEnabled, allowUnverifiedSmallGb, allowUnverifiedMaxGb] = await Promise.all([
      isMtnVerificationEnabled(),
      isMtnAllowUnverifiedSmallGbEnabled(),
      getMtnAllowUnverifiedMaxGb(),
    ]);

    // When verification enforcement is OFF, allow all numbers through with zero popup
    if (!verificationEnabled) {
      return NextResponse.json({
        verificationEnabled: false,
        allowUnverifiedSmallGb,
        allowUnverifiedMaxGb,
        unverifiedNumbers: [],
      });
    }

    // Normalize and filter valid Ghanaian phone numbers (including ported numbers)
    const mtnNumbersMap = new Map<string, string>(); // normalized -> original
    for (const raw of phoneNumbers) {
      const canonical = normalizeGhanaPhoneNumber(raw);
      if (isValidGhanaPhoneNumber(canonical)) {
        if (!mtnNumbersMap.has(canonical)) {
          mtnNumbersMap.set(canonical, raw);
        }
      }
    }

    if (mtnNumbersMap.size === 0) {
      return NextResponse.json({
        verificationEnabled,
        unverifiedNumbers: [],
      });
    }

    const canonicalList = Array.from(mtnNumbersMap.keys());
    const acceptedRows = await prisma.acceptedMtnNumber.findMany({
      where: { normalizedNumber: { in: canonicalList } },
      select: { normalizedNumber: true },
    });

    const acceptedSet = new Set(acceptedRows.map((r) => r.normalizedNumber));
    let pendingVerification: string[] = [];

    for (const [canonical, original] of mtnNumbersMap) {
      if (!acceptedSet.has(canonical)) {
        pendingVerification.push(original);
      }
    }

    // If provider verification is enabled, verify unverified numbers on the active MTN provider endpoint
    if (pendingVerification.length > 0) {
      try {
        const { getProviderRoutingConfig, getProviderForNetwork } = await import("@/lib/provider-apis/router");
        const { addAcceptedMtnNumber } = await import("@/lib/mtn-verification");
        const [config, activeMtnProvider] = await Promise.all([
          getProviderRoutingConfig(),
          getProviderForNetwork("MTN"),
        ]);

        // 1. TopUpGH verification (when TopUpGH is active for MTN or configured as active)
        if (
          activeMtnProvider === "TOPUPGH" &&
          config.topupgh.enabled &&
          config.topupgh.numberVerificationEnabled &&
          config.topupgh.apiKey &&
          config.topupgh.apiSecret
        ) {
          try {
            const { TopUpGhClient } = await import("@/lib/provider-apis/topupgh");
            const client = new TopUpGhClient(config.topupgh);
            const verifyRes = await client.checkBeneficiariesBulk(pendingVerification);
            const validSet = new Set(verifyRes.validNumbers.map((n) => normalizeGhanaPhoneNumber(n)));

            const toSave: string[] = [];
            for (const raw of pendingVerification) {
              const canon = normalizeGhanaPhoneNumber(raw);
              if (validSet.has(canon)) {
                acceptedSet.add(canon);
                toSave.push(canon);
              }
            }
            if (toSave.length > 0) {
              void Promise.allSettled(
                Array.from(new Set(toSave)).map((canon) =>
                  addAcceptedMtnNumber(
                    canon,
                    "TOPUPGH_API",
                    "GH Connect verified by GH Connect"
                  )
                )
              );
            }

            pendingVerification = pendingVerification.filter(
              (raw) => !acceptedSet.has(normalizeGhanaPhoneNumber(raw))
            );
          } catch (ghErr) {
            console.error("TopUpGH number verification error:", ghErr);
          }
        }
        // 2. Tskconnect verification endpoint (when Tskconnect is active for MTN)
        else if (
          activeMtnProvider === "TSKCONNECT" &&
          config.tskconnect.enabled &&
          config.tskconnect.numberVerificationEnabled &&
          config.tskconnect.apiKey
        ) {
          try {
            const { TskconnectClient } = await import("@/lib/provider-apis/tskconnect");
            const client = new TskconnectClient(config.tskconnect);
            const verifyRes = await client.verifyNumbers(pendingVerification);
            const validSet = new Set(verifyRes.validNumbers.map((n) => normalizeGhanaPhoneNumber(n)));

            const toSaveTsk: string[] = [];
            for (const raw of pendingVerification) {
              const canon = normalizeGhanaPhoneNumber(raw);
              if (validSet.has(canon)) {
                acceptedSet.add(canon);
                toSaveTsk.push(canon);
              }
            }
            if (toSaveTsk.length > 0) {
              void Promise.allSettled(
                Array.from(new Set(toSaveTsk)).map((canon) =>
                  addAcceptedMtnNumber(
                    canon,
                    "TSKCONNECT_API",
                    "TSK Connect verified by TSK Connect"
                  )
                )
              );
            }

            pendingVerification = pendingVerification.filter(
              (raw) => !acceptedSet.has(normalizeGhanaPhoneNumber(raw))
            );
          } catch (tskErr) {
            console.error("Tskconnect number verification error:", tskErr);
          }
        }
      } catch (err) {
        console.error("Provider verification check error:", err);
      }
    }

    const unverifiedNumbers = pendingVerification;

    // Split unverified numbers into:
    // - knownUnverifiedNumbers: already existed in BlockedMtnNumber registry
    // - unknownNumbers: brand new (not previously in AcceptedMtnNumber or BlockedMtnNumber)
    let knownUnverifiedNumbers: string[] = [];
    let unknownNumbers: string[] = [];

    if (unverifiedNumbers.length > 0) {
      const unverifiedCanonicals = Array.from(
        new Set(unverifiedNumbers.map((n) => normalizeGhanaPhoneNumber(n)).filter(Boolean))
      );
      const existingBlocked = await prisma.blockedMtnNumber.findMany({
        where: { normalizedNumber: { in: unverifiedCanonicals } },
        select: { normalizedNumber: true },
      });
      const existingBlockedSet = new Set(existingBlocked.map((b) => b.normalizedNumber));

      for (const num of unverifiedNumbers) {
        if (existingBlockedSet.has(normalizeGhanaPhoneNumber(num))) {
          knownUnverifiedNumbers.push(num);
        } else {
          unknownNumbers.push(num);
        }
      }

      void recordUnverifiedMtnNumbersBatch(
        unverifiedNumbers.map((num) => ({
          number: num,
          userId: user.id,
        }))
      ).catch((err) => {
        console.error("Failed to record unverified MTN numbers during check:", err);
      });
    }

    return NextResponse.json({
      verificationEnabled,
      allowUnverifiedSmallGb,
      allowUnverifiedMaxGb,
      unverifiedNumbers,
      knownUnverifiedNumbers,
      unknownNumbers,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
