import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getBlacklistEntries,
  addBlacklistNumbers,
  removeBlacklistNumbers,
  getStorefrontBlacklistEntries,
  getAllStorefrontBlacklistEntries,
  addStorefrontBlacklistNumbers,
  removeStorefrontBlacklistNumbers,
} from "@/lib/blacklist";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const params = new URL(request.url).searchParams;
    const listStorefronts = params.get("listStorefronts") === "1";
    const storefrontId = (params.get("storefrontId") || "").trim();
    const search = (params.get("search") || "").trim().toLowerCase();

    if (listStorefronts) {
      const [storefronts, allSf] = await Promise.all([
        prisma.storefront.findMany({
          orderBy: { name: "asc" },
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            user: { select: { name: true, email: true } },
          },
        }),
        getAllStorefrontBlacklistEntries(),
      ]);
      return NextResponse.json({
        storefronts,
        storefrontCounts: allSf.countsByStorefront,
        totalStorefrontBlocked: allSf.entries.length,
      });
    }

    if (storefrontId === "__all__") {
      const [allSf, storefronts] = await Promise.all([
        getAllStorefrontBlacklistEntries(),
        prisma.storefront.findMany({
          select: { id: true, name: true, slug: true },
        }),
      ]);
      const sfMap = new Map(storefronts.map((s) => [s.id, s]));
      const enriched = allSf.entries.map((e) => {
        const sf = sfMap.get(e.storefrontId);
        return {
          ...e,
          storefrontName: sf?.name || "Unknown Storefront",
          storefrontSlug: sf?.slug || "",
        };
      });
      const digitsSearch = search.replace(/\D/g, "");
      const filtered = search
        ? enriched.filter(
            (e) =>
              e.number.includes(digitsSearch || search) ||
              e.reason.toLowerCase().includes(search) ||
              e.addedBy.toLowerCase().includes(search) ||
              e.storefrontName.toLowerCase().includes(search) ||
              e.storefrontSlug.toLowerCase().includes(search)
          )
        : enriched;

      return NextResponse.json({
        scope: "storefront",
        storefrontId: "__all__",
        total: enriched.length,
        storefrontCounts: allSf.countsByStorefront,
        entries: filtered,
      });
    }

    const entries = storefrontId
      ? await getStorefrontBlacklistEntries(storefrontId)
      : await getBlacklistEntries({ bypassCache: true });

    const filtered = search
      ? entries.filter(
          (e) =>
            e.number.includes(search.replace(/\D/g, "") || search) ||
            e.reason.toLowerCase().includes(search) ||
            e.addedBy.toLowerCase().includes(search)
        )
      : entries;

    return NextResponse.json({
      scope: storefrontId ? "storefront" : "global",
      storefrontId: storefrontId || null,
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
    const storefrontId = String(body?.storefrontId || "").trim();
    const actor = admin.name || admin.email || "Admin";

    if (!rawNumbers || (Array.isArray(rawNumbers) && rawNumbers.length === 0)) {
      return apiError(400, "Provide one or more phone numbers to blacklist.");
    }

    if (storefrontId) {
      const sf = await prisma.storefront.findUnique({
        where: { id: storefrontId },
        select: { id: true, name: true },
      });
      if (!sf) {
        return apiError(404, "Selected storefront not found.");
      }
      const result = await addStorefrontBlacklistNumbers(storefrontId, rawNumbers, reason, `${actor} (Admin)`);
      return NextResponse.json({ success: true, scope: "storefront", storefrontName: sf.name, ...result });
    }

    const result = await addBlacklistNumbers(rawNumbers, reason, actor);
    return NextResponse.json({ success: true, scope: "global", ...result });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json().catch(() => ({}));
    const storefrontId = String(body?.storefrontId || "").trim();
    const numbers: string[] = Array.isArray(body?.numbers)
      ? body.numbers
      : body?.number
      ? [String(body.number)]
      : [];

    if (numbers.length === 0) {
      return apiError(400, "Provide one or more numbers to remove from the blacklist.");
    }

    const result = storefrontId
      ? await removeStorefrontBlacklistNumbers(storefrontId, numbers)
      : await removeBlacklistNumbers(numbers);

    return NextResponse.json({
      success: true,
      scope: storefrontId ? "storefront" : "global",
      ...result,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
