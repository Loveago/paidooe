import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { storefrontProductUpsertSchema, storefrontBulkPricingSchema } from "@/lib/validation";
import { requireStorefront, getMarkupBounds, toPesewas, fromPesewas, syncStorefrontProducts, resolveStorefrontWholesalePrices } from "@/lib/storefront";
import { resolveUserWholesalePrice } from "@/lib/orders";

function validateMarkup(price: number, cost: number, minP: number, maxP: number) {
  const markupP = price - cost;
  return markupP >= minP && (maxP === Number.MAX_SAFE_INTEGER || markupP <= maxP);
}

/** Owner product list with computed markup for the pricing screen. */
export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    await syncStorefrontProducts(storefront.id);
    const [products, allPackages] = await Promise.all([
      prisma.storefrontProduct.findMany({
        where: { storefrontId: storefront.id },
        include: { dataPackage: true },
        orderBy: [
          { dataPackage: { network: "asc" } },
          { dataPackage: { gbAmount: "asc" } },
          { dataPackage: { sortOrder: "asc" } },
        ],
      }),
      prisma.dataPackage.findMany({
        where: { active: true },
        orderBy: [{ network: "asc" }, { gbAmount: "asc" }, { sortOrder: "asc" }],
      }),
    ]);

    const costsMap = await resolveStorefrontWholesalePrices(user, allPackages);

    const packageCosts = allPackages
      .map((pkg) => ({
        id: pkg.id,
        network: pkg.network,
        gbAmount: pkg.gbAmount,
        name: pkg.name,
        cost: costsMap.get(pkg.id) ?? pkg.retailPriceGHS ?? 0,
      }))
      .sort((a, b) => {
        if (a.network !== b.network) return a.network.localeCompare(b.network);
        return a.gbAmount - b.gbAmount;
      });

    return NextResponse.json({ products, packages: packageCosts });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Create or update one product's retail price (resellers choose whatever markup they want). */
export async function PUT(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    if (storefront.status !== "ENABLED") return apiError(403, "Storefront is not active");
    const input = storefrontProductUpsertSchema.parse(await request.json());

    const pkg = await prisma.dataPackage.findUnique({ where: { id: input.packageId } });
    if (!pkg) return apiError(404, "Package not found");

    const sellingPrice = toPesewas(input.sellingPrice);
    const cost = toPesewas(await resolveUserWholesalePrice(user, pkg));
    if (sellingPrice < cost) {
      return apiError(400, `Price must be at least GHS ${fromPesewas(cost).toFixed(2)} to cover wholesale cost`);
    }

    const product = await prisma.storefrontProduct.upsert({
      where: { storefrontId_packageId: { storefrontId: storefront.id, packageId: input.packageId } },
      update: { sellingPrice, isActive: input.isActive },
      create: {
        storefrontId: storefront.id,
        packageId: input.packageId,
        sellingPrice,
        isActive: input.isActive,
      },
    });
    return NextResponse.json({ product });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Bulk markup: apply one markup amount on top of wholesale cost for the selected packages. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    if (storefront.status !== "ENABLED") return apiError(403, "Storefront is not active");
    const input = storefrontBulkPricingSchema.parse(await request.json());

    const packages = await prisma.dataPackage.findMany({
      where: { id: { in: input.packageIds } },
    });
    const markupP = toPesewas(input.markupPercent);

    const packagesWithCost = await Promise.all(
      packages.map(async (pkg) => ({
        pkg,
        cost: toPesewas(await resolveUserWholesalePrice(user, pkg)),
      }))
    );

    await prisma.$transaction(
      packagesWithCost.map(({ pkg, cost }) => {
        const price = cost + markupP;
        return prisma.storefrontProduct.upsert({
          where: { storefrontId_packageId: { storefrontId: storefront.id, packageId: pkg.id } },
          update: { sellingPrice: price },
          create: {
            storefrontId: storefront.id,
            packageId: pkg.id,
            sellingPrice: price,
            isActive: true,
          },
        });
      })
    );
    return NextResponse.json({ updated: packages.length });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Bulk show/hide selected storefront packages without changing prices. */
export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    if (storefront.status !== "ENABLED") return apiError(403, "Storefront is not active");
    const body = await request.json().catch(() => ({}));
    const packageIds: string[] = Array.isArray(body?.packageIds)
      ? body.packageIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    const isActive = Boolean(body?.isActive);

    if (packageIds.length === 0) {
      return apiError(400, "Select at least one package.");
    }

    const packages = await prisma.dataPackage.findMany({
      where: { id: { in: packageIds } },
    });
    if (packages.length === 0) {
      return apiError(404, "No matching packages found.");
    }

    const existingRows = await prisma.storefrontProduct.findMany({
      where: { storefrontId: storefront.id, packageId: { in: packages.map((p) => p.id) } },
      select: { packageId: true },
    });
    const existingSet = new Set(existingRows.map((r) => r.packageId));

    const missingPkgs = packages.filter((p) => !existingSet.has(p.id));
    const missingWithCost = await Promise.all(
      missingPkgs.map(async (pkg) => ({
        pkg,
        cost: toPesewas(await resolveUserWholesalePrice(user, pkg)),
      }))
    );

    await prisma.$transaction([
      prisma.storefrontProduct.updateMany({
        where: {
          storefrontId: storefront.id,
          packageId: { in: packages.map((p) => p.id) },
        },
        data: { isActive },
      }),
      ...missingWithCost.map(({ pkg, cost }) =>
        prisma.storefrontProduct.create({
          data: {
            storefrontId: storefront.id,
            packageId: pkg.id,
            sellingPrice: cost,
            isActive,
          },
        })
      ),
    ]);

    return NextResponse.json({
      updated: packages.length,
      isActive,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Deactivate a product (rows are kept for order history). */
export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireStorefront(user.id);
    const { packageId } = (await request.json()) as { packageId?: string };
    if (!packageId) return apiError(400, "packageId is required");

    await prisma.storefrontProduct.updateMany({
      where: { storefrontId: storefront.id, packageId },
      data: { isActive: false },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
