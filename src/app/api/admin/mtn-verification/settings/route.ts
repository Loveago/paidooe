import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  isMtnVerificationEnabled,
  setMtnVerificationEnabled,
  getMtnVerificationInstructions,
  setMtnVerificationInstructions,
  isMtnAllowUnverifiedSmallGbEnabled,
  setMtnAllowUnverifiedSmallGbEnabled,
  getMtnAllowUnverifiedMaxGb,
  setMtnAllowUnverifiedMaxGb,
} from "@/lib/mtn-verification";
import { handleRouteError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireAdmin();
    const [enabled, instructions, allowUnverifiedSmallGb, allowUnverifiedMaxGb] = await Promise.all([
      isMtnVerificationEnabled(),
      getMtnVerificationInstructions(),
      isMtnAllowUnverifiedSmallGbEnabled(),
      getMtnAllowUnverifiedMaxGb(),
    ]);

    return NextResponse.json({
      enabled,
      instructions,
      allowUnverifiedSmallGb,
      allowUnverifiedMaxGb,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const { enabled, instructions, allowUnverifiedSmallGb, allowUnverifiedMaxGb } = body;

    const prevEnabled = await isMtnVerificationEnabled();

    if (typeof enabled === "boolean") {
      await setMtnVerificationEnabled(enabled);
    }
    if (typeof instructions === "string") {
      await setMtnVerificationInstructions(instructions);
    }
    if (typeof allowUnverifiedSmallGb === "boolean") {
      await setMtnAllowUnverifiedSmallGbEnabled(allowUnverifiedSmallGb);
    }
    if (typeof allowUnverifiedMaxGb === "number" && Number.isFinite(allowUnverifiedMaxGb)) {
      await setMtnAllowUnverifiedMaxGb(allowUnverifiedMaxGb);
    }

    await recordAudit({
      actorLabel: admin.email,
      action: "ADMIN_UPDATED_MTN_VERIFICATION_SETTINGS",
      target: "settings:mtn_verification",
      previousValue: JSON.stringify({ enabled: prevEnabled }),
      newValue: JSON.stringify({ enabled, instructions, allowUnverifiedSmallGb, allowUnverifiedMaxGb }),
    });

    const [currentEnabled, currentInstructions, currentAllowSmallGb, currentMaxGb] = await Promise.all([
      isMtnVerificationEnabled(),
      getMtnVerificationInstructions(),
      isMtnAllowUnverifiedSmallGbEnabled(),
      getMtnAllowUnverifiedMaxGb(),
    ]);

    return NextResponse.json({
      success: true,
      enabled: currentEnabled,
      instructions: currentInstructions,
      allowUnverifiedSmallGb: currentAllowSmallGb,
      allowUnverifiedMaxGb: currentMaxGb,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
