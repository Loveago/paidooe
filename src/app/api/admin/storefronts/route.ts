import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, AuthError } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { adminStorefrontSchema } from "@/lib/validation";
import {
  ensureWallet,
  isValidSlug,
  slugify,
  RESERVED_SLUGS,
} from "@/lib/storefront";
import { sendEmail } from "@/lib/email";
import { buildStorefrontUrl, cleanDomain } from "@/lib/storefront-utils";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function notifyStorefrontOwner(params: {
  userId: string;
  storeName: string;
  slug: string;
  status: "APPROVED" | "REJECTED" | "ENABLED" | "REENABLED";
  reason?: string | null;
}): Promise<void> {
  try {
    const owner = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true, name: true, referredById: true },
    });
    if (!owner?.email) return;

    const domainSetting = await prisma.systemSetting.findUnique({
      where: { key: "storefront_domain" },
      select: { value: true },
    });
    const isSubAgent = Boolean(owner.referredById);
    const defaultDomain = isSubAgent ? "buydata.topiphy.com" : "topiphy.com";
    const domain = cleanDomain(domainSetting?.value || defaultDomain, defaultDomain);
    const storeUrl = buildStorefrontUrl(params.slug, domain);

    const safeName = escapeHtml(owner.name || "there");
    const safeStoreName = escapeHtml(params.storeName || params.slug);
    const safeReason = params.reason?.trim() ? escapeHtml(params.reason.trim()) : null;

    let subject = "";
    let heading = "";
    let badgeBg = "#DCFCE7";
    let badgeText = "#166534";
    let badgeLabel = "Approved";
    let messageHtml = "";
    let messageText = "";
    let ctaHtml = "";

    if (params.status === "REJECTED") {
      subject = `Storefront Application Rejected — ${params.storeName || params.slug}`;
      heading = "Storefront Application Update";
      badgeBg = "#FEE2E2";
      badgeText = "#991B1B";
      badgeLabel = "Rejected";
      const reasonBlockHtml = safeReason
        ? `<div style="margin: 20px 0; padding: 14px 16px; background-color: #FEF2F2; border-left: 4px solid #DC2626; border-radius: 6px; color: #7F1D1D; font-size: 14px; line-height: 1.5;">
             <strong>Reason for rejection:</strong><br/>${safeReason}
           </div>`
        : "";
      const reasonBlockText = params.reason?.trim()
        ? `\nReason for rejection: ${params.reason.trim()}\n`
        : "";
      messageHtml = `
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #475569; line-height: 1.6;">
          We reviewed your storefront application for <strong>${safeStoreName}</strong> (<code>/${escapeHtml(params.slug)}</code>), and we are unable to approve it at this time.
        </p>
        ${reasonBlockHtml}
        <p style="margin: 16px 0 0 0; font-size: 14px; color: #475569; line-height: 1.6;">
          If you have any questions or would like to update your details and re-apply, please contact support.
        </p>
      `;
      messageText = `Hello ${owner.name || "there"},\n\nWe reviewed your storefront application for "${params.storeName || params.slug}" (/${params.slug}), and we are unable to approve it at this time.${reasonBlockText}\nIf you have any questions or would like to re-apply, please contact support.\n\nBest regards,\nThe Toppify Team`;
    } else if (params.status === "REENABLED") {
      subject = `Your Storefront Has Been Re-enabled — ${params.storeName || params.slug}`;
      heading = "Storefront Re-enabled";
      badgeLabel = "Active";
      messageHtml = `
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #475569; line-height: 1.6;">
          Good news! Your storefront <strong>${safeStoreName}</strong> has been re-enabled and is now live for customers again.
        </p>
      `;
      messageText = `Hello ${owner.name || "there"},\n\nGood news! Your storefront "${params.storeName || params.slug}" has been re-enabled and is now live again.\n\nStore URL: ${storeUrl}\n\nBest regards,\nThe Toppify Team`;
      ctaHtml = `<div style="margin: 24px 0;"><a href="${storeUrl}" target="_blank" style="display: inline-block; background-color: #16A34A; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 24px; border-radius: 8px;">Visit Your Storefront</a></div>`;
    } else {
      const isApproved = params.status === "APPROVED";
      subject = isApproved
        ? `Your Storefront Has Been Approved — ${params.storeName || params.slug}`
        : `Your Storefront Is Now Active — ${params.storeName || params.slug}`;
      heading = isApproved ? "Storefront Approved!" : "Storefront Enabled!";
      badgeLabel = isApproved ? "Approved" : "Enabled";
      messageHtml = `
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #475569; line-height: 1.6;">
          Congratulations! Your storefront <strong>${safeStoreName}</strong> has been ${isApproved ? "approved" : "enabled"} and is now live. You can share your link with customers to start accepting orders.
        </p>
      `;
      messageText = `Hello ${owner.name || "there"},\n\nCongratulations! Your storefront "${params.storeName || params.slug}" has been ${isApproved ? "approved" : "enabled"} and is now live.\n\nStore URL: ${storeUrl}\n\nBest regards,\nThe Toppify Team`;
      ctaHtml = `<div style="margin: 24px 0;"><a href="${storeUrl}" target="_blank" style="display: inline-block; background-color: #2563EB; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 24px; border-radius: 8px;">Open Your Storefront</a></div>`;
    }

    const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; overflow: hidden;">
          <tr>
            <td style="padding: 28px 32px; border-bottom: 1px solid #E2E8F0;">
              <div style="display: inline-block; background-color: ${badgeBg}; color: ${badgeText}; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;">
                ${badgeLabel}
              </div>
              <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #0F172A;">${heading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 32px;">
              <p style="margin: 0 0 14px 0; font-size: 15px; font-weight: 600; color: #0F172A;">Hello ${safeName},</p>
              ${messageHtml}
              ${ctaHtml}
              <p style="margin: 20px 0 0 0; font-size: 12px; color: #64748B;">
                Storefront URL: <a href="${storeUrl}" style="color: #2563EB;">${escapeHtml(storeUrl)}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 18px 32px; background-color: #F8FAFC; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B;">
              &copy; ${new Date().getFullYear()} Toppify. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();

    await sendEmail({
      to: owner.email,
      toName: owner.name || undefined,
      subject,
      html,
      text: messageText,
    });
  } catch (err) {
    console.error("[Storefront Email] Failed to send status email:", err);
  }
}

/** Admin: list all storefronts with owner + wallet summary. */
export async function GET() {
  try {
    await requireAdmin();
    const storefronts = await prisma.storefront.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const wallets = await prisma.storefrontWallet.findMany();
    const balanceByUser = new Map(wallets.map((w) => [w.userId, w]));
    return NextResponse.json({
      storefronts: storefronts.map((s) => ({
        ...s,
        balance: balanceByUser.get(s.userId)?.balance ?? 0,
        pendingBalance: balanceByUser.get(s.userId)?.pendingBalance ?? 0,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Admin: enable a storefront (with slug), suspend it, or revoke access. */
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const input = adminStorefrontSchema.parse(await request.json());

    if (input.action === "APPROVE") {
      // Approve a PENDING application — optionally finalizing the public slug.
      const pending = await prisma.storefront.findUnique({ where: { userId: input.userId } });
      if (!pending || pending.status !== "PENDING") {
        return apiError(404, "No pending application for this user");
      }
      const slug = slugify(input.slug ?? pending.slug);
      if (!isValidSlug(slug) || RESERVED_SLUGS.has(slug)) {
        return apiError(400, "Provide a valid public store address (slug), e.g. kofi-data");
      }
      const taken = await prisma.storefront.findFirst({ where: { slug, NOT: { id: pending.id } } });
      if (taken) return apiError(409, "That store address is already taken");

      const storefront = await prisma.storefront.update({
        where: { id: pending.id },
        data: { status: "ENABLED", slug, rejectionNote: null },
      });
      await ensureWallet(input.userId);
      try {
        const { syncStorefrontProducts } = await import("@/lib/storefront");
        await syncStorefrontProducts(storefront.id, { force: true });
      } catch (syncErr) {
        console.error("Failed to sync storefront products on enable:", syncErr);
      }
      void notifyStorefrontOwner({
        userId: input.userId,
        storeName: storefront.name,
        slug: storefront.slug,
        status: "APPROVED",
      });
      return NextResponse.json({ storefront });
    }

    if (input.action === "REJECT") {
      const pending = await prisma.storefront.findUnique({ where: { userId: input.userId } });
      if (!pending || pending.status !== "PENDING") {
        return apiError(404, "No pending application for this user");
      }
      const storefront = await prisma.storefront.update({
        where: { id: pending.id },
        data: { status: "REJECTED", rejectionNote: input.note || null },
      });
      void notifyStorefrontOwner({
        userId: input.userId,
        storeName: storefront.name,
        slug: storefront.slug,
        status: "REJECTED",
        reason: input.note || null,
      });
      return NextResponse.json({ storefront });
    }

    if (input.action === "ENABLE") {
      const slug = slugify(input.slug ?? "");
      if (!isValidSlug(slug) || RESERVED_SLUGS.has(slug)) {
        return apiError(400, "Provide a valid public store address (slug), e.g. kofi-data");
      }
      const taken = await prisma.storefront.findFirst({
        where: { slug, NOT: { userId: input.userId } },
      });
      if (taken) return apiError(409, "That store address is already taken");

      const target = await prisma.user.findUnique({ where: { id: input.userId } });
      if (!target) return apiError(404, "User not found");

      const existingBefore = await prisma.storefront.findUnique({
        where: { userId: input.userId },
        select: { id: true, status: true },
      });

      // Default the public store name to the owner's name; the owner can
      // change it later in Storefront Settings (§11).
      const storefront = await prisma.storefront.upsert({
        where: { userId: input.userId },
        update: { status: "ENABLED", slug, rejectionNote: null },
        create: { userId: input.userId, slug, name: target.name, status: "ENABLED" },
      });
      await ensureWallet(input.userId);
      try {
        const { syncStorefrontProducts } = await import("@/lib/storefront");
        await syncStorefrontProducts(storefront.id, { force: true });
      } catch (syncErr) {
        console.error("Failed to sync storefront products on enable:", syncErr);
      }
      void notifyStorefrontOwner({
        userId: input.userId,
        storeName: storefront.name,
        slug: storefront.slug,
        status: existingBefore ? "REENABLED" : "ENABLED",
      });
      return NextResponse.json({ storefront });
    }

    const existing = await prisma.storefront.findUnique({ where: { userId: input.userId } });
    if (!existing) return apiError(404, "This user has no storefront");

    if (input.action === "SUSPEND") {
      const storefront = await prisma.storefront.update({
        where: { id: existing.id },
        data: { status: "SUSPENDED" },
      });
      return NextResponse.json({ storefront });
    }

    if (input.action === "REACTIVATE") {
      const storefront = await prisma.storefront.update({
        where: { id: existing.id },
        data: { status: "ENABLED", rejectionNote: null },
      });
      void notifyStorefrontOwner({
        userId: input.userId,
        storeName: storefront.name,
        slug: storefront.slug,
        status: "REENABLED",
      });
      return NextResponse.json({ storefront });
    }

    // REVOKE — store stays visible to its owner but the public page closes
    // and new sales stop (§6). Wallet + history are preserved.
    const storefront = await prisma.storefront.update({
      where: { id: existing.id },
      data: { status: "NOT_ENABLED" },
    });
    return NextResponse.json({ storefront });
  } catch (err) {
    return handleRouteError(err);
  }
}
