import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getBlacklistEntries,
  addBlacklistNumbers,
  removeBlacklistNumbers,
} from "@/lib/blacklist";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const search = (new URL(request.url).searchParams.get("search") || "").trim().toLowerCase();
    const entries = await getBlacklistEntries({ bypassCache: true });
    const filtered = search
      ? entries.filter(
          (e) =>
            e.number.includes(search.replace(/\D/g, "") || search) ||
            e.reason.toLowerCase().includes(search) ||
            e.addedBy.toLowerCase().includes(search)
        )
      : entries;

    return NextResponse.json({
      total: entries.length,
      entries: filtered,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const rawNumbers = body?.numbers ?? body?.number ?? "";
    const reason = String(body?.reason || "").trim();

    if (!rawNumbers || (Array.isArray(rawNumbers) && rawNumbers.length === 0)) {
      return apiError(400, "Provide one or more phone numbers to blacklist.");
    }

    const result = await addBlacklistNumbers(
      rawNumbers,
      reason,
      admin.name || admin.email || "Admin"
    );
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const numbers: string[] = Array.isArray(body?.numbers)
      ? body.numbers
      : body?.number
      ? [String(body.number)]
      : [];

    if (numbers.length === 0) {
      return apiError(400, "Provide one or more numbers to remove from the blacklist.");
    }

    const result = await removeBlacklistNumbers(numbers);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err);
  }
}
