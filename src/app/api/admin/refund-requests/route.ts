import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  approveRefundRequestByAdmin,
  getRefundRequestMode,
  listRefundRequests,
  rejectRefundRequestByAdmin,
  setRefundRequestMode,
} from "@/lib/refund-requests";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get("status") || "PENDING").toUpperCase();

    const [mode, all] = await Promise.all([
      getRefundRequestMode(),
      listRefundRequests(),
    ]);

    const counts = {
      pending: all.filter((r) => r.status === "PENDING").length,
      approved: all.filter((r) => r.status === "APPROVED").length,
      rejected: all.filter((r) => r.status === "REJECTED").length,
      cancelled: all.filter((r) => r.status === "CANCELLED_BY_USER").length,
      all: all.length,
    };

    const filtered =
      statusFilter === "ALL"
        ? all
        : statusFilter === "CANCELLED"
          ? all.filter((r) => r.status === "CANCELLED_BY_USER")
          : all.filter((r) => r.status === statusFilter);

    return NextResponse.json({ mode, counts, requests: filtered });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const rawMode = String(body?.mode || "").toLowerCase();
    if (rawMode !== "auto" && rawMode !== "manual") {
      return apiError(400, "Mode must be 'auto' or 'manual'");
    }
    const mode = await setRefundRequestMode(rawMode);
    return NextResponse.json({ ok: true, mode });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "").toLowerCase();
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.map((x: unknown) => String(x)).filter(Boolean)
      : body?.id
        ? [String(body.id)]
        : [];
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if ((action !== "approve" && action !== "reject") || ids.length === 0) {
      return apiError(400, "Provide action ('approve'|'reject') and at least one id");
    }

    let succeeded = 0;
    const errors: string[] = [];

    for (const id of ids) {
      const res =
        action === "approve"
          ? await approveRefundRequestByAdmin(id, { id: admin.id, email: admin.email })
          : await rejectRefundRequestByAdmin(id, { id: admin.id, email: admin.email }, reason);
      if (res.ok) succeeded += 1;
      else if (res.error) errors.push(`${id}: ${res.error}`);
    }

    return NextResponse.json({
      ok: true,
      action,
      succeeded,
      failed: errors.length,
      errors,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
