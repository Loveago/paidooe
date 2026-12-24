import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import {
  isMtnVerificationEnabled,
  normalizeGhanaPhoneNumber,
  isValidGhanaPhoneNumber,
} from "@/lib/mtn-verification";

const checkLocalSchema = z.object({
  phoneNumbers: z.array(z.string()).max(500),
});

/** Lightweight status check so the send page knows whether live verification is ON. */
export async function GET() {
  try {
    await requireUser();
    const verificationEnabled = await isMtnVerificationEnabled();
    return NextResponse.json({ verificationEnabled });
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * DB-only bulk MTN number verification check for live typing feedback.
 * - Never calls external provider APIs (zero rate-limit impact).
 * - Never writes to BlockedMtnNumber while typing.
 * - Checks phone number verification status only (ignores package GB limits).
 */
export async function POST(request: NextRequest) {
  try {
    await requireUser();
    const body = await request.json();
    const { phoneNumbers } = checkLocalSchema.parse(body);

    const verificationEnabled = await isMtnVerificationEnabled();
    if (!verificationEnabled) {
      return NextResponse.json({
        verificationEnabled: false,
        verified: [],
        unverified: [],
        unknown: [],
      });
    }

    const canonicalSet = new Set<string>();
    for (const raw of phoneNumbers) {
      const canonical = normalizeGhanaPhoneNumber(raw);
      if (isValidGhanaPhoneNumber(canonical)) {
        canonicalSet.add(canonical);
      }
    }

    const canonicalList = Array.from(canonicalSet);
    if (canonicalList.length === 0) {
      return NextResponse.json({
        verificationEnabled: true,
        verified: [],
        unverified: [],
        unknown: [],
      });
    }

    const [acceptedRows, blockedRows] = await Promise.all([
      prisma.acceptedMtnNumber.findMany({
        where: { normalizedNumber: { in: canonicalList } },
        select: { normalizedNumber: true },
      }),
      prisma.blockedMtnNumber.findMany({
        where: {
          normalizedNumber: { in: canonicalList },
          status: { not: "ACCEPTED" },
        },
        select: { normalizedNumber: true },
      }),
    ]);

    const acceptedSet = new Set(acceptedRows.map((r) => r.normalizedNumber));
    const blockedSet = new Set(blockedRows.map((r) => r.normalizedNumber));
    const verified: string[] = [];
    const unverified: string[] = [];
    const unknown: string[] = [];

    for (const num of canonicalList) {
      if (acceptedSet.has(num)) {
        verified.push(num);
      } else if (blockedSet.has(num)) {
        unverified.push(num);
      } else {
        unknown.push(num);
      }
    }

    return NextResponse.json({
      verificationEnabled: true,
      verified,
      unverified,
      unknown,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
