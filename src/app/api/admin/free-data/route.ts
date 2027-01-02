import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  generateFreeDataCode,
  isSpinEnabled,
  setSpinEnabled,
  isStorefrontSpinToggleRaw,
  setStorefrontSpinEnabled,
  isFreeDataRedeemEnabled,
  setFreeDataRedeemEnabled,
  getPromoBannerConfig,
  savePromoBannerConfig,
  getFreeDataClaimRule,
  saveFreeDataClaimRule,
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
      storefrontSpinEnabled,
      redeemEnabled,
      promoBanner,
      claimRule,
      codes,
      recentWinners,
      totalCodes,
      activeCodes,
      redeemedCodes,
      totalSpins,
      won1Gb,
      won2Gb,
      groupedWinners,
    ] = await Promise.all([
      isSpinEnabled(),
      isStorefrontSpinToggleRaw(),
      isFreeDataRedeemEnabled(),
      getPromoBannerConfig(),
      getFreeDataClaimRule(),
      prisma.freeDataCode.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      prisma.spinAttempt.findMany({
        where: { gbWon: { gt: 0 } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.freeDataCode.count(),
      prisma.freeDataCode.count({ where: { status: "ACTIVE" } }),
      prisma.freeDataCode.count({ where: { status: "REDEEMED" } }),
      prisma.spinAttempt.count(),
      prisma.spinAttempt.count({ where: { outcome: "WIN_1GB" } }),
      prisma.spinAttempt.count({ where: { outcome: "WIN_2GB" } }),
      prisma.spinAttempt.groupBy({
        by: ["userId"],
        where: { gbWon: { gt: 0 } },
        _count: { id: true },
        _sum: { gbWon: true },
      }),
    ]);

    // Collect all user IDs needed (recent winners + ranking winners + redeemedBy on codes)
    const redeemedUserIds = codes
      .map((c) => c.redeemedById)
      .filter((id): id is string => Boolean(id));
    const winnerUserIds = recentWinners
      .map((w) => w.userId)
      .filter((id) => !id.startsWith("email:"));
    const rankingUserIds = groupedWinners
      .map((g) => g.userId)
      .filter((id) => !id.startsWith("email:"));

    const allUserIds = Array.from(
      new Set([...winnerUserIds, ...rankingUserIds, ...redeemedUserIds])
    );

    const lookupUsers = allUserIds.length
      ? await prisma.user.findMany({
          where: { id: { in: allUserIds } },
          select: { id: true, name: true, email: true, phone: true, referredById: true },
        })
      : [];
    const userMap = new Map(lookupUsers.map((u) => [u.id, u]));

    const rankings = groupedWinners.map((g) => {
      const isEmail = g.userId.startsWith("email:");
      const u = isEmail ? null : userMap.get(g.userId) ?? null;
      const roleType: "CUSTOMER" | "AGENT" | "SUB_AGENT" = isEmail
        ? "CUSTOMER"
        : u?.referredById
          ? "SUB_AGENT"
          : "AGENT";
      const email = isEmail ? g.userId.slice("email:".length) : u?.email || "";
      const name = isEmail ? email : u?.name || u?.email || g.userId;
      return {
        userId: g.userId,
        name,
        email,
        roleType,
        codesWon: g._count.id,
        totalGbWon: g._sum.gbWon ?? 0,
      };
    });

    return NextResponse.json({
      enabled,
      storefrontSpinEnabled,
      redeemEnabled,
      promoBanner,
      claimRule,
      stats: {
        totalCodes,
        activeCodes,
        redeemedCodes,
        totalSpins,
        won1Gb,
        won2Gb,
      },
      codes: codes.map((c) => {
        const redeemer = c.redeemedById ? userMap.get(c.redeemedById) ?? null : null;
        return {
          ...c,
          redeemedByName: redeemer?.name || null,
          redeemedByEmail: redeemer?.email || null,
          expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
          redeemedAt: c.redeemedAt ? c.redeemedAt.toISOString() : null,
          createdAt: c.createdAt.toISOString(),
        };
      }),
      winners: recentWinners.map((w) => {
        const isEmail = w.userId.startsWith("email:");
        const u = isEmail ? null : userMap.get(w.userId) ?? null;
        return {
          id: w.id,
          userLabel: isEmail
            ? w.userId.slice("email:".length)
            : u?.name || u?.email || w.userId,
          userEmail: isEmail ? w.userId.slice("email:".length) : u?.email || "",
          spinDate: w.spinDate,
          gbWon: w.gbWon,
          code: w.code,
          createdAt: w.createdAt.toISOString(),
        };
      }),
      rankings,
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

    if (action === "toggle_storefront_spin") {
      const storefrontSpinEnabled = Boolean(body?.enabled);
      await setStorefrontSpinEnabled(storefrontSpinEnabled);
      return NextResponse.json({
        success: true,
        storefrontSpinEnabled,
        message: storefrontSpinEnabled
          ? "Agent Storefront Spin & Win turned ON."
          : "Agent Storefront Spin & Win hidden & turned OFF.",
      });
    }

    if (action === "toggle_redeem") {
      const redeemEnabled = Boolean(body?.enabled);
      await setFreeDataRedeemEnabled(redeemEnabled);
      return NextResponse.json({
        success: true,
        redeemEnabled,
        message: redeemEnabled
          ? "Free Data button & redemption turned ON."
          : "Free Data button hidden & redemption turned OFF.",
      });
    }

    if (action === "save_banner") {
      const saved = await savePromoBannerConfig(body?.banner || {});
      return NextResponse.json({
        success: true,
        promoBanner: saved,
        message: "Promo drop notice banner saved!",
      });
    }

    if (action === "reset_banner_views") {
      const { getPromoBannerConfig } = await import("@/lib/free-data");
      const current = await getPromoBannerConfig();
      const nextVersion = (current.resetVersion ?? 1) + 1;
      const saved = await savePromoBannerConfig({ ...current, resetVersion: nextVersion });
      return NextResponse.json({
        success: true,
        promoBanner: saved,
        message: "Banner views reset — users who closed it will see it again!",
      });
    }

    if (action === "save_claim_rule") {
      const saved = await saveFreeDataClaimRule(body?.claimRule || {});
      return NextResponse.json({
        success: true,
        claimRule: saved,
        message: saved.enabled
          ? `Order condition ON: minimum ${saved.minOrders} order(s) required.`
          : "Order condition turned OFF — anyone with a valid code can redeem.",
      });
    }

    if (action === "generate") {
      type MixEntry = { gbAmount: number; quantity: number };
      const rawMix: MixEntry[] = Array.isArray(body?.mix)
        ? body.mix
            .map((entry: Record<string, unknown>) => ({
              gbAmount: Math.max(1, Math.min(100, Math.floor(Number(entry?.gbAmount) || 0))),
              quantity: Math.max(0, Math.min(500, Math.floor(Number(entry?.quantity) || 0))),
            }))
            .filter((entry: MixEntry) => entry.gbAmount >= 1 && entry.quantity > 0)
        : [
            {
              gbAmount: Math.max(1, Math.min(100, Math.floor(Number(body?.gbAmount) || 1))),
              quantity: Math.min(500, Math.max(1, Math.floor(Number(body?.quantity) || 1))),
            },
          ];

      // Merge duplicate GB sizes
      const mergedMap = new Map<number, number>();
      for (const item of rawMix) {
        mergedMap.set(item.gbAmount, (mergedMap.get(item.gbAmount) ?? 0) + item.quantity);
      }
      const mix = Array.from(mergedMap.entries())
        .map(([gbAmount, quantity]) => ({ gbAmount, quantity }))
        .sort((a, b) => a.gbAmount - b.gbAmount);

      const totalRequested = mix.reduce((sum, item) => sum + item.quantity, 0);
      if (totalRequested <= 0) {
        return apiError(400, "Enter a quantity for at least one data size.");
      }
      if (totalRequested > 500) {
        return apiError(400, `Total quantity cannot exceed 500 codes per batch (got ${totalRequested}).`);
      }

      const summaryParts = mix.map((m) => `${m.quantity}×${m.gbAmount}GB`);
      const note =
        String(body?.note || "").trim().slice(0, 160) ||
        `Admin bulk (${summaryParts.join(", ")})`;
      const expiryDaysRaw = Number(body?.expiryDays);
      const expiresAt =
        Number.isFinite(expiryDaysRaw) && expiryDaysRaw > 0
          ? new Date(Date.now() + Math.min(365, Math.floor(expiryDaysRaw)) * 24 * 60 * 60 * 1000)
          : null;

      const generatedCodes = new Set<string>();
      const rows: Array<{
        code: string;
        gbAmount: number;
        source: string;
        status: string;
        note: string;
        createdById: string;
        expiresAt: Date | null;
      }> = [];

      for (const item of mix) {
        let added = 0;
        while (added < item.quantity) {
          const code = generateFreeDataCode(item.gbAmount);
          if (generatedCodes.has(code)) continue;
          generatedCodes.add(code);
          rows.push({
            code,
            gbAmount: item.gbAmount,
            source: "ADMIN",
            status: "ACTIVE",
            note,
            createdById: admin.id,
            expiresAt,
          });
          added++;
        }
      }

      // Cryptographically random Fisher-Yates shuffle so sizes are randomly distributed
      for (let i = rows.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        const tmp = rows[i];
        rows[i] = rows[j];
        rows[j] = tmp;
      }

      await prisma.freeDataCode.createMany({
        data: rows,
        skipDuplicates: true,
      });

      return NextResponse.json({
        success: true,
        generated: rows.length,
        breakdown: mix,
        codes: rows.map((d) => ({ code: d.code, gbAmount: d.gbAmount })),
        message: `Generated ${rows.length} shuffled Free Data code(s): ${summaryParts.join(", ")}.`,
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

    if (action === "delete") {
      const ids: string[] = Array.isArray(body?.ids)
        ? body.ids.filter((x: unknown): x is string => typeof x === "string" && x.length > 0)
        : body?.id
          ? [String(body.id)]
          : [];
      if (ids.length === 0) return apiError(400, "No code ID(s) provided.");

      const deleted = await prisma.freeDataCode.deleteMany({
        where: { id: { in: ids } },
      });

      return NextResponse.json({
        success: true,
        deleted: deleted.count,
        message: `Deleted ${deleted.count} Free Data code(s).`,
      });
    }

    return apiError(400, "Unknown action.");
  } catch (err) {
    return handleRouteError(err);
  }
}
