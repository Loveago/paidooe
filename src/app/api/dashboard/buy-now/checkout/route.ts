import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { resolveUserWholesalePrice } from "@/lib/orders";
import { calculatePaystackFee, getPaystackFeePercentAsync } from "@/lib/paystack";
import { checkPaymentAvailability, initializeGatewayPayment } from "@/lib/payment-gateway";
import { savePendingBuyNowCheckout, deletePendingBuyNowCheckout } from "@/lib/buy-now";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";

interface CartItemInput {
  phoneNumber: string;
  packageId: string;
  expectedPrice?: number;
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const availability = await checkPaymentAvailability("orders");
    if (!availability.allowed) {
      return apiError(503, availability.reason || "Online order payments are currently disabled.");
    }

    const body = await req.json().catch(() => ({}));
    const rawItems: CartItemInput[] = Array.isArray(body?.items) ? body.items : [];

    if (rawItems.length === 0) {
      return apiError(400, "Your cart is empty.");
    }
    if (rawItems.length > 50) {
      return apiError(400, "Maximum 50 items per Buy Now checkout.");
    }

    const pkgIds = Array.from(new Set(rawItems.map((i) => String(i.packageId || "")).filter(Boolean)));
    const packages = await prisma.dataPackage.findMany({
      where: { id: { in: pkgIds }, active: true },
    });
    const pkgMap = new Map(packages.map((p) => [p.id, p]));

    const validatedItems: Array<{
      phoneNumber: string;
      packageId: string;
      network: string;
      gbAmount: number;
      amount: number;
      name: string;
    }> = [];

    let totalGhs = 0;
    for (const raw of rawItems) {
      const phone = normalizeGhanaPhoneNumber(String(raw?.phoneNumber || ""));
      if (!isValidGhanaPhoneNumber(phone)) {
        return apiError(400, `Invalid Ghanaian phone number: ${raw?.phoneNumber || ""}`);
      }
      const pkg = pkgMap.get(String(raw?.packageId || ""));
      if (!pkg) {
        return apiError(400, "One or more selected packages are no longer available.");
      }
      const price = Number(await resolveUserWholesalePrice(user, pkg));
      if (!Number.isFinite(price) || price <= 0) {
        return apiError(400, `Invalid price for package ${pkg.name}.`);
      }
      const roundedPrice = Math.round(price * 100) / 100;
      const expectedNum =
        typeof raw?.expectedPrice === "number" && Number.isFinite(raw.expectedPrice)
          ? Math.round(raw.expectedPrice * 100) / 100
          : null;
      if (expectedNum !== null && Math.abs(expectedNum - roundedPrice) >= 0.01) {
        return NextResponse.json(
          {
            error: `Price for ${pkg.name} changed from GHS ${expectedNum.toFixed(2)} to GHS ${roundedPrice.toFixed(2)}. Prices have been updated — please review your cart and try again.`,
            code: "PRICE_CHANGED",
            packageId: pkg.id,
            oldPrice: expectedNum,
            newPrice: roundedPrice,
          },
          { status: 409 }
        );
      }

      totalGhs += roundedPrice;
      validatedItems.push({
        phoneNumber: phone,
        packageId: pkg.id,
        network: pkg.network,
        gbAmount: pkg.gbAmount,
        amount: roundedPrice,
        name: pkg.name,
      });
    }

    totalGhs = Math.round(totalGhs * 100) / 100;
    const feePercent = availability.gateway === "moolre" ? 0 : await getPaystackFeePercentAsync();
    const feeCalc = calculatePaystackFee(totalGhs, feePercent);
    const amountPesewas = feeCalc.totalPesewas;
    const now = new Date();
    const datePart = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let randPart = "";
    for (let i = 0; i < 6; i++) {
      randPart += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const reference = `BUY-${datePart}-${randPart}`;

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      `https://${req.headers.get("host") || "topit9.com"}`;
    const cleanOrigin = origin.replace(/\/+$/, "");
    const callbackUrl = `${cleanOrigin}/dashboard/buy-now?reference=${encodeURIComponent(reference)}`;

    await savePendingBuyNowCheckout({
      reference,
      userId: user.id,
      items: validatedItems,
      subtotalGhs: totalGhs,
      feePercent,
      feeGhs: feeCalc.feeGhs,
      totalWithFeeGhs: feeCalc.totalGhs,
      gateway: availability.gateway,
      createdAt: new Date().toISOString(),
    });

    let auth: Awaited<ReturnType<typeof initializeGatewayPayment>>;
    try {
      auth = await initializeGatewayPayment({
        email: user.email,
        amountPesewas,
        reference,
        callbackUrl,
        webhookUrl: `${cleanOrigin}/api/webhooks/moolre`,
        metadata: {
          type: "BUY_NOW_CART",
          reference,
          userId: user.id,
          subtotalGhs: totalGhs,
          feePercent,
          feeGhs: feeCalc.feeGhs,
          totalWithFeeGhs: feeCalc.totalGhs,
          items: validatedItems,
        },
        gatewayOverride: availability.gateway,
      });
    } catch (initErr) {
      await deletePendingBuyNowCheckout(reference);
      throw initErr;
    }

    return NextResponse.json({
      authorizationUrl: auth.authorization_url,
      gateway: auth.gateway,
      reference,
      subtotalAmount: totalGhs,
      feePercent,
      feeAmount: feeCalc.feeGhs,
      totalAmount: feeCalc.totalGhs,
      itemCount: validatedItems.length,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
