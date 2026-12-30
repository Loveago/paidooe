import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  isValidSlug,
  slugify,
  RESERVED_SLUGS,
  syncStorefrontProducts,
  resolveStorefrontWholesalePrices,
  toPesewas,
} from "@/lib/storefront";

export const dynamic = "force-dynamic";

const productUpdateSchema = z.object({
  id: z.string().min(1),
  sellingPrice: z.number().int().min(0), // pesewas
  isActive: z.boolean(),
});

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  slug: z.string().trim().min(1).max(60).optional(),
  description: z.string().max(1000).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  whatsapp: z.string().max(40).nullable().optional(),
  whatsappGroupLink: z.string().max(300).nullable().optional(),
  email: z.string().max(120).nullable().optional(),
  location: z.string().max(120).nullable().optional(),
  contactText: z.string().max(200).nullable().optional(),
  whatsappLabel: z.string().max(60).nullable().optional(),
  notice: z.string().max(500).nullable().optional(),
  rejectionNote: z.string().max(500).nullable().optional(),
  status: z.enum(["ENABLED", "SUSPENDED", "PENDING", "REJECTED", "NOT_ENABLED"]).optional(),
  isActive: z.boolean().optional(),
  reviewsEnabled: z.boolean().optional(),
  afaEnabled: z.boolean().optional(),
  afaPriceGHS: z.number().min(0).max(10000).nullable().optional(),
  products: z.array(productUpdateSchema).optional(),
  syncProducts: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;

    await syncStorefrontProducts(id);

    const storefront = await prisma.storefront.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, username: true, role: true, pricingProfileId: true, referredById: true } },
        products: {
          include: {
            dataPackage: {
              select: {
                id: true,
                name: true,
                network: true,
                gbAmount: true,
                retailPriceGHS: true,
                active: true,
              },
            },
          },
          orderBy: [
            { dataPackage: { network: "asc" } },
            { dataPackage: { gbAmount: "asc" } },
          ],
        },
        _count: { select: { orders: true, reviews: true } },
      },
    });

    if (!storefront) return apiError(404, "Storefront not found");

    const allPkgs = await prisma.dataPackage.findMany({
      where: { id: { in: storefront.products.map((p) => p.dataPackage.id) } },
    });
    const costsMap = await resolveStorefrontWholesalePrices(
      {
        id: storefront.user.id,
        role: storefront.user.role,
        pricingProfileId: storefront.user.pricingProfileId,
        referredById: storefront.user.referredById,
      },
      allPkgs
    );

    const enriched = {
      ...storefront,
      products: storefront.products.map((p) => ({
        ...p,
        ownerCostGHS: costsMap.get(p.dataPackage.id) ?? p.dataPackage.retailPriceGHS ?? null,
      })),
    };

    return NextResponse.json({ storefront: enriched }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const input = patchSchema.parse(body);

    const existing = await prisma.storefront.findUnique({ where: { id } });
    if (!existing) return apiError(404, "Storefront not found");

    const data: Record<string, unknown> = {};

    if (input.name !== undefined) data.name = input.name;
    if (input.slug !== undefined) {
      const nextSlug = slugify(input.slug);
      if (!isValidSlug(nextSlug) || RESERVED_SLUGS.has(nextSlug)) {
        return apiError(400, "Invalid store slug. Use 3-32 lowercase letters, numbers, or hyphens.");
      }
      if (nextSlug !== existing.slug) {
        const taken = await prisma.storefront.findFirst({
          where: { slug: nextSlug, NOT: { id } },
          select: { id: true },
        });
        if (taken) {
          return apiError(409, `Slug "${nextSlug}" is already taken by another storefront.`);
        }
        data.slug = nextSlug;
      }
    }

    const nullableStringFields = [
      "description",
      "phone",
      "whatsapp",
      "whatsappGroupLink",
      "email",
      "location",
      "contactText",
      "whatsappLabel",
      "notice",
      "rejectionNote",
    ] as const;

    for (const field of nullableStringFields) {
      if (input[field] !== undefined) {
        const v = typeof input[field] === "string" ? input[field]!.trim() : input[field];
        data[field] = v === "" ? null : v;
      }
    }

    if (input.status !== undefined) data.status = input.status;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.reviewsEnabled !== undefined) data.reviewsEnabled = input.reviewsEnabled;
    if (input.afaEnabled !== undefined) data.afaEnabled = input.afaEnabled;
    if (input.afaPriceGHS !== undefined) {
      data.afaPricePesewas = input.afaPriceGHS === null ? null : toPesewas(input.afaPriceGHS);
    }

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.storefront.update({ where: { id }, data });
      }
      if (input.products && input.products.length > 0) {
        for (const p of input.products) {
          await tx.storefrontProduct.updateMany({
            where: { id: p.id, storefrontId: id },
            data: { sellingPrice: p.sellingPrice, isActive: p.isActive },
          });
        }
      }
    });

    if (input.syncProducts) {
      await syncStorefrontProducts(id);
    }

    const updated = await prisma.storefront.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, username: true } },
        products: {
          include: {
            dataPackage: {
              select: {
                id: true,
                name: true,
                network: true,
                gbAmount: true,
                retailPriceGHS: true,
                active: true,
              },
            },
          },
          orderBy: [
            { dataPackage: { network: "asc" } },
            { dataPackage: { gbAmount: "asc" } },
          ],
        },
        _count: { select: { orders: true, reviews: true } },
      },
    });

    await recordAudit({
      userId: admin.id,
      actorLabel: admin.email,
      action: "storefront.admin_update",
      target: `storefront:${id}`,
      newValue: JSON.stringify({
        updatedFields: Object.keys(data),
        productsUpdated: input.products?.length ?? 0,
        syncProducts: Boolean(input.syncProducts),
      }),
    }).catch(() => {});

    return NextResponse.json({ storefront: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;

    const existing = await prisma.storefront.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true },
    });
    if (!existing) return apiError(404, "Storefront not found");

    await prisma.storefront.delete({ where: { id } });

    await recordAudit({
      userId: admin.id,
      actorLabel: admin.email,
      action: "storefront.admin_delete",
      target: `storefront:${id}`,
      previousValue: JSON.stringify(existing),
    }).catch(() => {});

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
