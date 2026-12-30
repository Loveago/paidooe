import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  generateFreeDataCode,
  isSpinEnabled,
  nextUtcMidnightISO,
  rollSpinOutcome,
  todaySpinDateUTC,
  SPIN_SEGMENTS,
} from "@/lib/free-data";

export async function GET() {
  try {
    const user = await requireUser();
    const spinDate = todaySpinDateUTC();

    const [enabled, todayAttempt, myCodes, totalSpins] = await Promise.all([
      isSpinEnabled(),
      prisma.spinAttempt.findUnique({
        where: { userId_spinDate: { userId: user.id, spinDate } },
      }),
      prisma.freeDataCode.findMany({
        where: { ownerUserId: user.id },
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          code: true,
          gbAmount: true,
          status: true,
          redeemedPhone: true,
          redeemedNet: true,
          expiresAt: true,
          redeemedAt: true,
          createdAt: true,
        },
      }),
      prisma.spinAttempt.count({ where: { userId: user.id } }),
    ]);

    return NextResponse.json({
      enabled,
      canSpinToday: enabled && !todayAttempt,
      todayDate: spinDate,
      nextResetAt: nextUtcMidnightISO(),
      lastSpin: todayAttempt
        ? {
            outcome: todayAttempt.outcome,
            gbWon: todayAttempt.gbWon,
            code: todayAttempt.code,
            createdAt: todayAttempt.createdAt.toISOString(),
          }
        : null,
      totalSpins,
      segments: SPIN_SEGMENTS,
      myCodes: myCodes.map((c) => ({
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

export async function POST() {
  try {
    const user = await requireUser();
    const enabled = await isSpinEnabled();
    if (!enabled) {
      return apiError(403, "Spin & Win is currently paused by the administrator.");
    }

    const spinDate = todaySpinDateUTC();
    const rolled = rollSpinOutcome();

    let result: {
      outcome: string;
      gbWon: number;
      code: string | null;
      segmentIndex: number;
      nextResetAt: string;
    };

    try {
      result = await prisma.$transaction(async (tx) => {
        // Unique constraint (userId, spinDate) strictly enforces 1 spin per day per user
        let generatedCode: string | null = null;
        if (rolled.gbWon > 0) {
          let unique = false;
          for (let attempt = 0; attempt < 8 && !unique; attempt++) {
            const candidate = generateFreeDataCode(rolled.gbWon);
            const exists = await tx.freeDataCode.findUnique({
              where: { code: candidate },
              select: { id: true },
            });
            if (!exists) {
              generatedCode = candidate;
              unique = true;
            }
          }
          if (!generatedCode) {
            throw new Error("CODE_GEN_FAILED");
          }

          const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
          await tx.freeDataCode.create({
            data: {
              code: generatedCode,
              gbAmount: rolled.gbWon,
              source: "SPIN",
              status: "ACTIVE",
              ownerUserId: user.id,
              note: `Won via daily Spin & Win (${spinDate})`,
              expiresAt,
            },
          });
        }

        await tx.spinAttempt.create({
          data: {
            userId: user.id,
            spinDate,
            outcome: rolled.outcome,
            gbWon: rolled.gbWon,
            code: generatedCode,
          },
        });

        return {
          outcome: rolled.outcome,
          gbWon: rolled.gbWon,
          code: generatedCode,
          segmentIndex: rolled.segmentIndex,
          nextResetAt: nextUtcMidnightISO(),
        };
      });
    } catch (txErr: any) {
      if (txErr?.code === "P2002") {
        return apiError(429, "You already used your daily spin today. Come back tomorrow!");
      }
      throw txErr;
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
