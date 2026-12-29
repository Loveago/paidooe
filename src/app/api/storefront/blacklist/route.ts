import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getStorefrontBlacklistEntries,
  addStorefrontBlacklistNumbers,
  removeStorefrontBlacklistNumbers,
} from "@/lib/blacklist";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const search = (new URL(request.url).searchParams.get("search") || "").trim().toLowerCase();
    const entries = await getStorefrontBlacklistEntries(storefront.id);
    const filtered = search
      ? entries.filter(
          (e) =>
            e.number.includes(search.replace(/\D/g, "") || search) ||
            e.reason.toLowerCase().includes(search)
        )
      : entries;

    return NextResponse.json({
      storefrontId: storefront.id,
      storefrontName: storefront.name,
      total: entries.length,
      entries: filtered,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));
    const rawNumbers = body?.numbers ?? body?.number ?? "";
    const reason = String(body?.reason || "").trim();

    if (!rawNumbers || (Array.isArray(rawNumbers) && rawNumbers.length === 0)) {
      return apiError(400, "Provide one or more phone numbers to blacklist on your storefront.");
    }

    const result = await addStorefrontBlacklistNumbers(
      storefront.id,
      rawNumbers,
      reason,
      user.name || user.email || "Store Owner"
    );
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));
    const numbers: string[] = Array.isArray(body?.numbers)
      ? body.numbers
      : body?.number
      ? [String(body.number)]
      : [];

    if (numbers.length === 0) {
      return apiError(400, "Provide one or more numbers to remove from your storefront blacklist.");
    }

    const result = await removeStorefrontBlacklistNumbers(storefront.id, numbers);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err);
  }
}
