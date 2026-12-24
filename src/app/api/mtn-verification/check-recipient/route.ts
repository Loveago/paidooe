import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  isMtnVerificationEnabled,
  isMtnAllowUnverifiedSmallGbEnabled,
  getMtnAllowUnverifiedMaxGb,
  normalizeGhanaPhoneNumber,
  isValidGhanaPhoneNumber,
} from "@/lib/mtn-verification";

const schema = z.object({
  phoneNumber: z.string().min(9).max(20),
});

/**
 * Public DB-only single-recipient MTN verification check for Storefront & Buy Now forms.
 * - Never calls external provider APIs (zero rate-limit impact).
 * - Never writes to BlockedMtnNumber while typing.
 * Returns:
 *   status: "verified" | "unverified" | "unknown"
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phoneNumber } = schema.parse(body);

    const [verificationEnabled, allowUnverifiedSmallGb, allowUnverifiedMaxGb] = await Promise.all([
      isMtnVerificationEnabled(),
      isMtnAllowUnverifiedSmallGbEnabled(),
      getMtnAllowUnverifiedMaxGb(),
    ]);

    if (!verificationEnabled) {
      return NextResponse.json({
        verificationEnabled: false,
        allowUnverifiedSmallGb,
        allowUnverifiedMaxGb,
        status: "verified" as const,
      });
    }

    const canonical = normalizeGhanaPhoneNumber(phoneNumber);
    if (!isValidGhanaPhoneNumber(canonical)) {
      return NextResponse.json({
        verificationEnabled: true,
        allowUnverifiedSmallGb,
        allowUnverifiedMaxGb,
        status: "unknown" as const,
      });
    }

    const accepted = await prisma.acceptedMtnNumber.findUnique({
      where: { normalizedNumber: canonical },
      select: { id: true },
    });
    if (accepted) {
      return NextResponse.json({
        verificationEnabled: true,
        allowUnverifiedSmallGb,
        allowUnverifiedMaxGb,
        status: "verified" as const,
      });
    }

    const blocked = await prisma.blockedMtnNumber.findUnique({
      where: { normalizedNumber: canonical },
      select: { id: true },
    });
    if (blocked) {
      return NextResponse.json({
        verificationEnabled: true,
        allowUnverifiedSmallGb,
        allowUnverifiedMaxGb,
        status: "unverified" as const,
      });
    }

    return NextResponse.json({
      verificationEnabled: true,
      allowUnverifiedSmallGb,
      allowUnverifiedMaxGb,
      status: "unknown" as const,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
