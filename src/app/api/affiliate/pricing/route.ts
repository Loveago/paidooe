import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getAgentAffiliatePricingSheet,
  saveAgentAffiliatePricingSheet,
  setAgentPackageVisibility,
  deleteOrHideAgentPackagePrice,
} from "@/lib/affiliate";

export async function GET() {
  try {
    const user = await requireUser();
    const sheet = await getAgentAffiliatePricingSheet(user.id);
    return NextResponse.json({ sheet });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();

    if (!Array.isArray(body.prices)) {
      return apiError(400, "prices array is required.");
    }

    const saved = await saveAgentAffiliatePricingSheet(user.id, body.prices);

    return NextResponse.json({
      success: true,
      count: saved.length,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const packageId = String(body?.packageId || "").trim();
    if (!packageId) {
      return apiError(400, "packageId is required.");
    }

    const patch: { isFrozen?: boolean; isHidden?: boolean } = {};
    if (typeof body?.isFrozen === "boolean") patch.isFrozen = body.isFrozen;
    if (typeof body?.isHidden === "boolean") patch.isHidden = body.isHidden;

    if (Object.keys(patch).length === 0) {
      return apiError(400, "Provide isFrozen or isHidden boolean.");
    }

    const updated = await setAgentPackageVisibility(user.id, packageId, patch);
    return NextResponse.json({ success: true, item: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const packageId = url.searchParams.get("packageId")?.trim() || "";
    const mode = url.searchParams.get("mode") === "hide" ? "hide" : "reset";

    if (!packageId) {
      return apiError(400, "packageId query param is required.");
    }

    const result = await deleteOrHideAgentPackagePrice(user.id, packageId, mode);
    return NextResponse.json({ success: true, mode, result });
  } catch (err) {
    return handleRouteError(err);
  }
}
