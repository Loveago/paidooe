import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  VPS_PUBLIC_IP,
  validateCustomDomain,
  removeCustomDomainOnVps,
} from "@/lib/custom-domains";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    return NextResponse.json({
      vpsIp: VPS_PUBLIC_IP,
      slug: storefront.slug,
      customDomain: storefront.customDomain ?? null,
      customDomainStatus: storefront.customDomainStatus || "NONE",
      customDomainError: storefront.customDomainError ?? null,
      customDomainVerifiedAt: storefront.customDomainVerifiedAt?.toISOString() ?? null,
      customDomainSslExpiresAt: storefront.customDomainSslExpiresAt?.toISOString() ?? null,
      customDomainLastCheckAt: storefront.customDomainLastCheckAt?.toISOString() ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await req.json().catch(() => ({}));
    const rawDomain = String(body?.domain || "");

    const check = validateCustomDomain(rawDomain);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    // Ensure no other storefront already claimed this domain
    const existing = await prisma.storefront.findUnique({
      where: { customDomain: check.domain },
      select: { id: true },
    });
    if (existing && existing.id !== storefront.id) {
      return NextResponse.json(
        { error: "This domain is already connected to another storefront." },
        { status: 409 }
      );
    }

    // If changing from an old active domain, clean up its Nginx config safely first
    if (storefront.customDomain && storefront.customDomain !== check.domain) {
      await removeCustomDomainOnVps(storefront.customDomain).catch(() => null);
    }

    const updated = await prisma.storefront.update({
      where: { id: storefront.id },
      data: {
        customDomain: check.domain,
        customDomainStatus: "PENDING_DNS",
        customDomainError: null,
        customDomainVerifiedAt: null,
        customDomainSslExpiresAt: null,
        customDomainLastCheckAt: null,
      },
      select: {
        customDomain: true,
        customDomainStatus: true,
        customDomainError: true,
        customDomainVerifiedAt: true,
        customDomainSslExpiresAt: true,
        customDomainLastCheckAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      vpsIp: VPS_PUBLIC_IP,
      ...updated,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);

    if (storefront.customDomain) {
      await removeCustomDomainOnVps(storefront.customDomain).catch(() => null);
    }

    await prisma.storefront.update({
      where: { id: storefront.id },
      data: {
        customDomain: null,
        customDomainStatus: "NONE",
        customDomainError: null,
        customDomainVerifiedAt: null,
        customDomainSslExpiresAt: null,
        customDomainLastCheckAt: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
