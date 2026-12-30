import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  generateFreeDataCode,
  isSpinEnabled,
  setSpinEnabled,
} from "@/lib/free-data";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const params = new URL(request.url).searchParams;
    const status = (params.get("status") || "ALL").toUpperCase();
    const search = (params.get("search") || "").trim();

    const where: Record<string, unknown> = {};
    if (["ACTIVE", "REDEEMED", "DISABLED"].includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { code: { contains: search, mode: "insensitive" } },
        { redeemedPhone: { contains: search, mode: "insensitive" } },
        { note: { contains: search, mode: "insensitive" } },
      ];
    }

    const [
      enabled,
      codes,
      totalCodes,
      activeCodes,
      redeemedCodes,
      totalSpins,
      won1Gb,
      won2Gb,
    ] = await Promise.all([
      isSpinEnabled(),
      prisma.freeDataCode.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      prisma.freeDataCode.count(),
      prisma.freeDataCode.count({ where: { status: "ACTIVE" } }),
      prisma.freeDataCode.count({ where: { status: "REDEEMED" } }),
      prisma.spinAttempt.count(),
      prisma.spinAttempt.count({ where: { outcome: "WIN_1GB" } }),
      prisma.spinAttempt.count({ where: { outcome: "WIN_2GB" } }),
    ]);

    return NextResponse.json({
      enabled,
      stats: {
        totalCodes,
        activeCodes,
        redeemedCodes,
        totalSpins,
        won1Gb,
        won2Gb,
      },
      codes: codes.map((c) => ({
        ...c,
        expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
        redeemedAt: c.redeemedAt ? c.redeemedAt.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "");

    if (action === "toggle_spin") {
      const enabled = Boolean(body?.enabled);
      await setSpinEnabled(enabled);
      return NextResponse.json({
        success: true,
        enabled,
        message: enabled ? "Spin & Win turned ON." : "Spin & Win paused.",
      });
    }

    if (action === "generate") {
      const gbAmount = Number(body?.gbAmount) === 2 ? 2 : 1;
      const quantity = Math.min(500, Math.max(1, Math.floor(Number(body?.quantity) || 1)));
      const note = String(body?.note || "").trim().slice(0, 160) || `Admin bulk (${gbAmount} GB)`;
      const expiryDaysRaw = Number(body?.expiryDays);
      const expiresAt =
        Number.isFinite(expiryDaysRaw) && expiryDaysRaw > 0
          ? new Date(Date.now() + Math.min(365, Math.floor(expiryDaysRaw)) * 24 * 60 * 60 * 1000)
          : null;

      const generated = new Set<string>();
      while (generated.size < quantity) {
        generated.add(generateFreeDataCode(gbAmount));
      }

      const data = Array.from(generated).map((code) => ({
        code,
        gbAmount,
        source: "ADMIN",
        status: "ACTIVE",
        note,
        createdById: admin.id,
        expiresAt,
      }));

      await prisma.freeDataCode.createMany({
        data,
        skipDuplicates: true,
      });

      return NextResponse.json({
        success: true,
        generated: data.length,
        codes: data.map((d) => d.code),
        message: `Generated ${data.length} Free Data code(s) (${gbAmount} GB each).`,
      });
    }

    if (action === "disable" || action === "enable") {
      const ids: string[] = Array.isArray(body?.ids)
        ? body.ids.filter((x: unknown): x is string => typeof x === "string" && x.length > 0)
        : body?.id
          ? [String(body.id)]
          : [];
      if (ids.length === 0) return apiError(400, "No code ID(s) provided.");

      const updated = await prisma.freeDataCode.updateMany({
        where: {
          id: { in: ids },
          status: action === "disable" ? "ACTIVE" : "DISABLED",
        },
        data: { status: action === "disable" ? "DISABLED" : "ACTIVE" },
      });

      return NextResponse.json({
        success: true,
        updated: updated.count,
      });
    }

    return apiError(400, "Unknown action.");
  } catch (err) {
    return handleRouteError(err);
  }
}
