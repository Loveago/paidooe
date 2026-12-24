import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  isValidGhanaPhoneNumber,
  normalizeGhanaPhoneNumber,
} from "@/lib/mtn-verification";

const PUBLIC_VERIFY_EMAIL = "public-verify@topiphy.com";

const submitSchema = z.object({
  numbers: z.array(z.string()).min(1, "Enter at least one phone number").max(500, "Maximum 500 numbers per submission"),
});

async function getOrCreatePublicVerifyUser() {
  const existing = await prisma.user.findUnique({
    where: { email: PUBLIC_VERIFY_EMAIL },
    select: { id: true },
  });
  if (existing) return existing;

  // Non-loginable dedicated system account for unauthenticated verify.topiphy.com requests
  const unguessableHash = crypto.randomBytes(32).toString("hex");
  return prisma.user.upsert({
    where: { email: PUBLIC_VERIFY_EMAIL },
    update: {},
    create: {
      email: PUBLIC_VERIFY_EMAIL,
      name: "Public Verify Portal",
      passwordHash: `LOCKED:${unguessableHash}`,
      role: "USER",
      status: "ACTIVE",
      balance: 0,
    },
    select: { id: true },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { numbers } = submitSchema.parse(body);

    const uniqueValid = new Set<string>();
    const invalid: string[] = [];

    for (const raw of numbers) {
      const trimmed = String(raw || "").trim();
      if (!trimmed) continue;
      const normalized = normalizeGhanaPhoneNumber(trimmed);
      if (isValidGhanaPhoneNumber(normalized)) {
        uniqueValid.add(normalized);
      } else {
        invalid.push(trimmed);
      }
    }

    const candidates = Array.from(uniqueValid);
    if (candidates.length === 0) {
      return apiError(400, "No valid Ghanaian phone numbers found.");
    }

    const [owner, acceptedRows, pendingRows] = await Promise.all([
      getOrCreatePublicVerifyUser(),
      prisma.acceptedMtnNumber.findMany({
        where: { normalizedNumber: { in: candidates } },
        select: { normalizedNumber: true },
      }),
      prisma.mtnVerificationRequest.findMany({
        where: {
          normalizedNumber: { in: candidates },
          status: { in: ["SUBMITTED", "PROCESSING"] },
        },
        select: { normalizedNumber: true },
      }),
    ]);

    const acceptedSet = new Set(acceptedRows.map((r) => r.normalizedNumber));
    const pendingSet = new Set(pendingRows.map((r) => r.normalizedNumber));

    const alreadyVerified: string[] = [];
    const alreadyPending: string[] = [];
    const toSubmit: string[] = [];

    for (const num of candidates) {
      if (acceptedSet.has(num)) {
        alreadyVerified.push(num);
      } else if (pendingSet.has(num)) {
        alreadyPending.push(num);
      } else {
        toSubmit.push(num);
      }
    }

    if (toSubmit.length > 0) {
      const now = new Date();
      await prisma.mtnVerificationRequest.createMany({
        data: toSubmit.map((num) => ({
          userId: owner.id,
          number: num,
          normalizedNumber: num,
          status: "SUBMITTED",
          submittedAt: now,
        })),
      });

      await prisma.blockedMtnNumber
        .updateMany({
          where: { normalizedNumber: { in: toSubmit }, status: "UNVERIFIED" },
          data: { status: "SUBMITTED" },
        })
        .catch(() => {});
    }

    let batchCode: string | null = null;
    if (candidates.length > 1) {
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      for (let attempt = 0; attempt < 5; attempt++) {
        let codePart = "";
        for (let i = 0; i < 6; i++) {
          codePart += alphabet[crypto.randomInt(0, alphabet.length)];
        }
        const candidateCode = `VRF-${codePart}`;
        const key = `public_verify_batch:${candidateCode}`;
        const exists = await prisma.systemSetting.findUnique({ where: { key }, select: { key: true } });
        if (!exists) {
          await prisma.systemSetting.create({
            data: {
              key,
              value: JSON.stringify({
                code: candidateCode,
                numbers: candidates,
                createdAt: new Date().toISOString(),
              }),
            },
          });
          batchCode = candidateCode;
          break;
        }
      }
    }

    return NextResponse.json({
      submitted: toSubmit.length,
      alreadyVerified: alreadyVerified.length,
      alreadyPending: alreadyPending.length,
      invalid: invalid.length,
      total: candidates.length,
      batchCode,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
