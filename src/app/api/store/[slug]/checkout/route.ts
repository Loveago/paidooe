import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { handleRouteError, apiError, getRequestOrigin } from "@/lib/api-helpers";
import { storefrontCheckoutSchema } from "@/lib/validation";
import {
  getEnabledStorefrontBySlug,
  toPesewas,
  fromPesewas,
  nextStorefrontSeq,
  storefrontOrderCode,
  generateStorefrontOrderCode,
} from "@/lib/storefront";
import { getPaystackFeePercentAsync } from "@/lib/paystack";
import { checkPaymentAvailability, initializeGatewayPayment } from "@/lib/payment-gateway";
import { validateMtnOrderRecipient } from "@/lib/mtn-verification";
import { resolveUserWholesalePrice, getOrderAvailabilityStatus } from "@/lib/orders";
import {
  getNetworkAvailabilityState,
  getNetworkUnavailableMessage,
  normalizeNetworkKey,
} from "@/lib/network-availability";
import { REORDER_ALLOWED_RAW_STATUSES } from "@/lib/types";

/**
 * Public storefront checkout (no sign-in): validates the bundle + recipient
 * number, records a PENDING StorefrontOrder with a server-computed commission
 * and returns Paystack's hosted checkout URL. Settlement happens via the
 * webhook and/or the redirect callback (both idempotent on paymentReference).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const rawBody = await request.json();
    const input = storefrontCheckoutSchema.parse(rawBody);
    const expectedPriceNum =
      rawBody && typeof rawBody.expectedPrice === "number" && Number.isFinite(rawBody.expectedPrice)
        ? rawBody.expectedPrice
        : null;

    const availability = await getOrderAvailabilityStatus();
    if (!availability.available) {
      return apiError(503, availability.message);
    }

    const storefrontEnabledSetting = await prisma.systemSetting.findUnique({
      where: { key: "storefront_feature_enabled" },
    });
    if (storefrontEnabledSetting?.value === "false") {
      return apiError(503, "Storefront ordering is currently paused by administrator.");
    }

    const storefront = await getEnabledStorefrontBySlug(slug);
    if (!storefront || storefront.status !== "ENABLED") {
      return apiError(404, "Store not found");
    }
    if (!storefront.isActive) {
      return apiError(400, "This store is temporarily paused by the owner and not accepting orders at this time.");
    }
    const paymentAvailability = await checkPaymentAvailability("storefront");
    if (!paymentAvailability.allowed) {
      return apiError(503, paymentAvailability.reason || "Online payment is not available right now.");
    }

    const product = await prisma.storefrontProduct.findUnique({
      where: { storefrontId_packageId: { storefrontId: storefront.id, packageId: input.packageId } },
      include: { dataPackage: true },
    });
    if (!product || !product.isActive) {
      return apiError(404, "That bundle is not available");
    }

    // Block only if the same recipient number AND data volume has an outstanding order
    // (anything other than Delivered, Cancel and Refund, or Refunded and Re-imbursed).
    const existingOutstanding = await prisma.order.findFirst({
      where: {
        phoneNumber: input.customerPhone,
        gbAmount: product.dataPackage.gbAmount,
        status: { notIn: REORDER_ALLOWED_RAW_STATUSES },
      },
      select: { id: true, status: true },
    });
    if (existingOutstanding) {
      return apiError(
        400,
        `An order already exists for ${input.customerPhone} (${product.dataPackage.gbAmount}GB).`
      );
    }
    const { networks: networkMap, reasons: networkReasons } = await getNetworkAvailabilityState();
    if (networkMap[normalizeNetworkKey(product.dataPackage.network)] === false) {
      return apiError(
        400,
        getNetworkUnavailableMessage(product.dataPackage.network, networkReasons)
      );
    }

    // Blacklist Check (GLOBAL first, then THIS storefront's own blacklist — before Paystack charge)
    const { isPhoneBlacklistedForStorefront } = await import("@/lib/blacklist");
    const blCheck = await isPhoneBlacklistedForStorefront(storefront.id, input.customerPhone);
    if (blCheck.blocked) {
      return apiError(
        403,
        blCheck.scope === "storefront"
          ? `This phone number (${blCheck.number}) is blocked from purchasing on this storefront.`
          : `This phone number (${blCheck.number}) is blacklisted and cannot purchase data.`
      );
    }

    // Central MTN Number Verification Check (§16, §17)
    const mtnCheck = await validateMtnOrderRecipient(
      input.customerPhone,
      product.dataPackage.network,
      storefront.userId,
      { gbAmount: product.dataPackage.gbAmount }
    );
    if (!mtnCheck.allowed) {
      return apiError(400, mtnCheck.reason ?? "MTN number verification required.");
    }

    // Server-side only commission: sellingPrice - current reseller cost (§48).
    const owner = await prisma.user.findUnique({
      where: { id: storefront.userId },
      select: { id: true, role: true, pricingProfileId: true, referredById: true },
    });
    const ownerCostGHS = await resolveUserWholesalePrice(owner || storefront.userId, product.dataPackage);
    const { getStorefrontPromoConfig, getEffectiveStorefrontPricePesewas } = await import(
      "@/lib/storefront-promo"
    );
    const promoConfig = await getStorefrontPromoConfig(storefront.id);
    let sellingPrice = getEffectiveStorefrontPricePesewas(
      product.sellingPrice,
      product.packageId,
      promoConfig
    );
    const productCost = toPesewas(ownerCostGHS);
    if (sellingPrice < productCost) {
      sellingPrice = productCost;
    }
    if (expectedPriceNum !== null && Math.abs(toPesewas(expectedPriceNum) - sellingPrice) >= 1) {
      const oldPrice = Math.round(expectedPriceNum * 100) / 100;
      const newPrice = fromPesewas(sellingPrice);
      return NextResponse.json(
        {
          error: `Price changed from GHS ${oldPrice.toFixed(2)} to GHS ${newPrice.toFixed(2)}. Prices have been updated — please review and try again.`,
          code: "PRICE_CHANGED",
          oldPrice,
          newPrice,
        },
        { status: 409 }
      );
    }
    const commission = Math.max(0, sellingPrice - productCost);

    const seq = await prisma.$transaction(async (tx) => nextStorefrontSeq(tx, "storefrontOrder"));
    const paymentReference = generateStorefrontOrderCode();
    const resolvedCustomerEmail = input.customerEmail?.trim().toLowerCase() ?? "";
    if (!resolvedCustomerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedCustomerEmail)) {
      return apiError(400, "A valid email address is required to complete your storefront order.");
    }

    const row = await prisma.storefrontOrder.create({
      data: {
        seq,
        storefrontId: storefront.id,
        productId: product.id,
        customerPhone: input.customerPhone,
        customerEmail: resolvedCustomerEmail,
        sellingPrice,
        productCost,
        commission,
        status: "AWAITING_PAYMENT",
        commissionState: "UNPAID",
        paymentReference,
      },
    });

    const feePercent = paymentAvailability.gateway === "moolre" ? 0 : await getPaystackFeePercentAsync();
    const feePesewas = Math.round(sellingPrice * (feePercent / 100));
    const totalPesewas = sellingPrice + feePesewas;

    try {
      const origin = getRequestOrigin(request);

      const authorization = await initializeGatewayPayment({
        email: resolvedCustomerEmail,
        amountPesewas: totalPesewas,
        reference: paymentReference,
        callbackUrl: `${origin}/api/store/paystack/callback`,
        webhookUrl: `${origin}/api/webhooks/moolre`,
        metadata: {
          storefrontOrderId: row.id,
          slug,
          seq,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          sellingPrice,
          feePercent,
          feePesewas,
          totalPesewas,
        },
        gatewayOverride: paymentAvailability.gateway,
      });
      return NextResponse.json({
        reference: paymentReference,
        orderCode: paymentReference, // same as Paystack reference for easy tracking
        amount: fromPesewas(totalPesewas),
        basePrice: fromPesewas(sellingPrice),
        fee: fromPesewas(feePesewas),
        authorizationUrl: authorization.authorization_url,
      });
    } catch (initErr) {
      // No orphan rows if Paystack rejects the initialization
      await prisma.storefrontOrder.delete({ where: { id: row.id } }).catch(() => undefined);
      return apiError(502, initErr instanceof Error ? initErr.message : "Payment initialization failed");
    }
  } catch (err) {
    return handleRouteError(err);
  }
}
