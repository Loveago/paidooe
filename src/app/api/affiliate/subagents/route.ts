import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { setDirectSubAgentStatus } from "@/lib/affiliate";

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));

    const subAgentId = String(body?.subAgentId || "").trim();
    const status = body?.status === "SUSPENDED" ? "SUSPENDED" : body?.status === "ACTIVE" ? "ACTIVE" : null;

    if (!subAgentId || !status) {
      return apiError(400, "subAgentId and valid status (ACTIVE | SUSPENDED) are required.");
    }

    const updated = await setDirectSubAgentStatus(user.id, subAgentId, status);
    return NextResponse.json({ success: true, subAgent: updated });
  } catch (err: any) {
    if (err?.message?.includes("downline") || err?.message?.includes("staff")) {
      return apiError(403, err.message);
    }
    return handleRouteError(err);
  }
}
