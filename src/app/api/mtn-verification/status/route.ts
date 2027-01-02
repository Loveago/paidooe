import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isMtnVerificationEnabled } from "@/lib/mtn-verification";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const verificationEnabled = await isMtnVerificationEnabled();
    if (!verificationEnabled) {
      return NextResponse.json({
        verificationEnabled: false,
        lastUpdatedAt: null,
      });
    }

    const agg = await prisma.acceptedMtnNumber.aggregate({
      _max: { updatedAt: true },
    });

    return NextResponse.json({
      verificationEnabled: true,
      lastUpdatedAt: agg._max.updatedAt ? agg._max.updatedAt.toISOString() : null,
    });
  } catch (err) {
    console.error("Failed to load MTN verification status:", err);
    return NextResponse.json(
      { verificationEnabled: false, lastUpdatedAt: null },
      { status: 500 }
    );
  }
}
