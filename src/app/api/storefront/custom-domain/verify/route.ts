import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  CUSTOM_DOMAIN_COOLDOWN_MS,
  VPS_PUBLIC_IP,
  checkCustomDomainDns,
  provisionCustomDomainOnVps,
  validateCustomDomain,
} from "@/lib/custom-domains";

export async function POST(req: Request) {
  let lockedStorefrontId: string | null = null;
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);

    if (!storefront.customDomain) {
      return NextResponse.json(
        { error: "Save your custom domain first before clicking Verify." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    if (body?.dnsConfirmed !== true) {
      return NextResponse.json(
        { error: "Please confirm that you have pointed your DNS records first." },
        { status: 400 }
      );
    }

    const valid = validateCustomDomain(storefront.customDomain);
    if (!valid.ok) {
      return NextResponse.json({ error: valid.error }, { status: 400 });
    }

    // Rate-limit Certbot verification attempts (prevents Let's Encrypt 5/hr lockout)
    if (storefront.customDomainLastCheckAt) {
      const elapsed = Date.now() - storefront.customDomainLastCheckAt.getTime();
      if (elapsed < CUSTOM_DOMAIN_COOLDOWN_MS) {
        const waitSec = Math.ceil((CUSTOM_DOMAIN_COOLDOWN_MS - elapsed) / 1000);
        return NextResponse.json(
          {
            error: `Please wait ${waitSec} seconds before verifying again (rate-limit protection).`,
          },
          { status: 429 }
        );
      }
    }

    // Atomic lock: prevent two concurrent Certbot runs on the same storefront
    const claim = await prisma.storefront.updateMany({
      where: {
        id: storefront.id,
        customDomainStatus: { not: "VERIFYING" },
      },
      data: {
        customDomainStatus: "VERIFYING",
        customDomainLastCheckAt: new Date(),
        customDomainError: null,
      },
    });

    if (claim.count === 0) {
      return NextResponse.json(
        { error: "Verification is already in progress. Please wait a moment." },
        { status: 409 }
      );
    }
    lockedStorefrontId = storefront.id;

    // Step 1: Verify DNS points directly to our VPS IP
    const dnsResult = await checkCustomDomainDns(valid.domain, VPS_PUBLIC_IP);
    if (!dnsResult.apexOk) {
      await prisma.storefront.update({
        where: { id: storefront.id },
        data: {
          customDomainStatus: "PENDING_DNS",
          customDomainError: dnsResult.error || `DNS does not point to ${VPS_PUBLIC_IP} yet.`,
        },
      });
      return NextResponse.json(
        {
          ok: false,
          status: "PENDING_DNS",
          error: dnsResult.error,
          dns: dnsResult,
        },
        { status: 400 }
      );
    }

    // Step 2: Provision isolated Nginx vhost + run Certbot SSL (auto-rollback on any error)
    const provision = await provisionCustomDomainOnVps(
      valid.domain,
      storefront.slug,
      dnsResult.wwwOk
    );

    if (!provision.ok) {
      await prisma.storefront.update({
        where: { id: storefront.id },
        data: {
          customDomainStatus: "FAILED",
          customDomainError: provision.error || "SSL provisioning failed.",
        },
      });
      return NextResponse.json(
        {
          ok: false,
          status: "FAILED",
          error: provision.error,
        },
        { status: 500 }
      );
    }

    const expiresAt = provision.expiresAt ? new Date(provision.expiresAt) : null;
    const validExpiresAt = expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt : null;

    await prisma.storefront.update({
      where: { id: storefront.id },
      data: {
        customDomainStatus: "ACTIVE",
        customDomainError: null,
        customDomainVerifiedAt: new Date(),
        customDomainSslExpiresAt: validExpiresAt,
      },
    });

    return NextResponse.json({
      ok: true,
      status: "ACTIVE",
      domain: valid.domain,
      sslDomains: provision.sslDomains,
      expiresAt: validExpiresAt?.toISOString() ?? null,
    });
  } catch (err) {
    if (lockedStorefrontId) {
      await prisma.storefront
        .update({
          where: { id: lockedStorefrontId },
          data: {
            customDomainStatus: "FAILED",
            customDomainError: "Unexpected verification error. Please try again.",
          },
        })
        .catch(() => null);
    }
    return handleRouteError(err);
  }
}
