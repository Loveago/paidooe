import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import {
  isValidGhanaPhoneNumber,
  normalizeGhanaPhoneNumber,
} from "@/lib/mtn-verification";

export const dynamic = "force-dynamic";

type PublicStatus = "VERIFIED" | "PENDING" | "REJECTED" | "UNVERIFIED" | "UNKNOWN";

interface StatusItem {
  number: string;
  status: PublicStatus;
  updatedAt: string | null;
}

async function resolveStatusesForNumbers(numbers: string[]): Promise<StatusItem[]> {
  if (numbers.length === 0) return [];

  const [acceptedRows, requestRows, blockedRows] = await Promise.all([
    prisma.acceptedMtnNumber.findMany({
      where: { normalizedNumber: { in: numbers } },
      select: { normalizedNumber: true, verifiedAt: true, updatedAt: true },
    }),
    prisma.mtnVerificationRequest.findMany({
      where: { normalizedNumber: { in: numbers } },
      orderBy: { createdAt: "desc" },
      select: {
        normalizedNumber: true,
        status: true,
        verifiedAt: true,
        rejectedAt: true,
        updatedAt: true,
      },
    }),
    prisma.blockedMtnNumber.findMany({
      where: { normalizedNumber: { in: numbers }, status: { not: "ACCEPTED" } },
      select: { normalizedNumber: true, updatedAt: true },
    }),
  ]);

  const acceptedMap = new Map(acceptedRows.map((r) => [r.normalizedNumber, r]));
  const latestReqMap = new Map<string, (typeof requestRows)[number]>();
  for (const r of requestRows) {
    if (!latestReqMap.has(r.normalizedNumber)) {
      latestReqMap.set(r.normalizedNumber, r);
    }
  }
  const blockedMap = new Map(blockedRows.map((r) => [r.normalizedNumber, r]));

  return numbers.map((num) => {
    const acc = acceptedMap.get(num);
    if (acc) {
      return {
        number: num,
        status: "VERIFIED" as const,
        updatedAt: (acc.verifiedAt ?? acc.updatedAt)?.toISOString() ?? null,
      };
    }

    const req = latestReqMap.get(num);
    if (req) {
      if (req.status === "VERIFIED") {
        return {
          number: num,
          status: "VERIFIED" as const,
          updatedAt: (req.verifiedAt ?? req.updatedAt)?.toISOString() ?? null,
        };
      }
      if (req.status === "SUBMITTED" || req.status === "PROCESSING") {
        return {
          number: num,
          status: "PENDING" as const,
          updatedAt: req.updatedAt?.toISOString() ?? null,
        };
      }
      if (req.status === "REJECTED") {
        return {
          number: num,
          status: "REJECTED" as const,
          updatedAt: (req.rejectedAt ?? req.updatedAt)?.toISOString() ?? null,
        };
      }
    }

    const blk = blockedMap.get(num);
    if (blk) {
      return {
        number: num,
        status: "UNVERIFIED" as const,
        updatedAt: blk.updatedAt?.toISOString() ?? null,
      };
    }

    return {
      number: num,
      status: "UNKNOWN" as const,
      updatedAt: null,
    };
  });
}

function summarize(items: StatusItem[]) {
  const counts = {
    total: items.length,
    verified: 0,
    pending: 0,
    rejected: 0,
    unverified: 0,
    unknown: 0,
  };
  for (const item of items) {
    if (item.status === "VERIFIED") counts.verified++;
    else if (item.status === "PENDING") counts.pending++;
    else if (item.status === "REJECTED") counts.rejected++;
    else if (item.status === "UNVERIFIED") counts.unverified++;
    else counts.unknown++;
  }
  return counts;
}

export async function GET(request: NextRequest) {
  try {
    const rawQuery = request.nextUrl.searchParams.get("query")?.trim() || "";
    if (!rawQuery) {
      return apiError(400, "Enter a phone number or tracking code (e.g. VRF-XXXXXX).");
    }

    const upper = rawQuery.toUpperCase();

    // Lookup by bulk verification tracking code (VRF-XXXXXX)
    if (upper.startsWith("VRF-")) {
      const setting = await prisma.systemSetting.findUnique({
        where: { key: `public_verify_batch:${upper}` },
        select: { value: true },
      });
      if (!setting?.value) {
        return apiError(404, `No verification batch found for code ${upper}.`);
      }

      let parsed: { code?: string; numbers?: string[]; createdAt?: string } = {};
      try {
        parsed = JSON.parse(setting.value);
      } catch {
        return apiError(500, "Stored verification batch data is invalid.");
      }

      const numbers = Array.isArray(parsed.numbers)
        ? Array.from(new Set(parsed.numbers.map((n) => normalizeGhanaPhoneNumber(String(n))).filter(Boolean)))
        : [];
      const items = await resolveStatusesForNumbers(numbers);

      return NextResponse.json(
        {
          mode: "batch",
          code: upper,
          createdAt: parsed.createdAt ?? null,
          summary: summarize(items),
          items,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Lookup by single Ghanaian phone number
    const normalized = normalizeGhanaPhoneNumber(rawQuery);
    if (!isValidGhanaPhoneNumber(normalized)) {
      return apiError(
        400,
        "Enter a valid 10-digit Ghanaian phone number (e.g. 0241234567) or a tracking code (e.g. VRF-XXXXXX)."
      );
    }

    const items = await resolveStatusesForNumbers([normalized]);
    return NextResponse.json(
      {
        mode: "single",
        code: null,
        createdAt: null,
        summary: summarize(items),
        items,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
