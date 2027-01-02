import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { truncateUsername } from "@/lib/validation";
import { isDeletedAccountBlocked } from "@/lib/deleted-accounts";

const checkSchema = z.object({
  field: z.enum(["username", "email", "phone"]),
  value: z.string().trim().min(1).max(160),
});

function buildPhoneVariants(raw: string): string[] {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  const normalized = normalizeGhanaPhoneNumber(trimmed);
  const variants = new Set<string>([trimmed]);
  if (digits) variants.add(digits);
  if (normalized) {
    variants.add(normalized);
    if (normalized.startsWith("0") && normalized.length === 10) {
      variants.add("233" + normalized.slice(1));
      variants.add("+233" + normalized.slice(1));
    }
  }
  return Array.from(variants).filter(Boolean);
}

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const rl = rateLimit(`check-avail:${ip}`, 60, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Too many requests. Please wait a moment.");
    }

    const input = checkSchema.parse(await request.json());

    if (input.field === "username") {
      const normalizedUsername = truncateUsername(input.value.trim().toLowerCase());
      const existing = await prisma.user.findFirst({
        where: {
          username: { equals: normalizedUsername, mode: "insensitive" },
          status: { not: "PENDING_PAYMENT" },
        },
        select: { id: true },
      });
      return NextResponse.json({
        available: !existing,
        message: existing ? "This username is already taken. Please choose another." : null,
      });
    }

    if (input.field === "email") {
      const deletedBlock = await isDeletedAccountBlocked({ email: input.value });
      if (deletedBlock.blockedEmail) {
        return NextResponse.json({
          available: false,
          message: "This email address cannot be used to create a new account.",
        });
      }
      const existing = await prisma.user.findFirst({
        where: {
          email: { equals: input.value.toLowerCase(), mode: "insensitive" },
          status: { not: "PENDING_PAYMENT" },
        },
        select: { id: true },
      });
      return NextResponse.json({
        available: !existing,
        message: existing ? "An account with this email already exists." : null,
      });
    }

    const deletedPhoneBlock = await isDeletedAccountBlocked({ phone: input.value });
    if (deletedPhoneBlock.blockedPhone) {
      return NextResponse.json({
        available: false,
        message: "This phone number cannot be used to create a new account.",
      });
    }

    const variants = buildPhoneVariants(input.value);
    const existing = await prisma.user.findFirst({
      where: {
        phone: { in: variants },
        status: { not: "PENDING_PAYMENT" },
      },
      select: { id: true },
    });
    return NextResponse.json({
      available: !existing,
      message: existing ? "This phone number is already registered to another account." : null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
