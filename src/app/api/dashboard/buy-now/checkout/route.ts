import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { resolveUserWholesalePrice } from "@/lib/orders";
import { initializeTransaction, isPaystackConfigured } from "@/lib/paystack";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";

interface CartItemInput {
  phoneNumber: string;
  packageId: string;
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const configured = await isPaystackConfigured();
    if (!configured) {
      return apiError(400, "Paystack is not configured. Please contact support.");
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

      totalGhs += price;
      validatedItems.push({
        phoneNumber: phone,
        packageId: pkg.id,
        network: pkg.network,
        gbAmount: pkg.gbAmount,
        amount: Math.round(price * 100) / 100,
        name: pkg.name,
      });
    }

    totalGhs = Math.round(totalGhs * 100) / 100;
    const amountPesewas = Math.round(totalGhs * 100);
    const reference = `BUY-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      `https://${req.headers.get("host") || "topit9.com"}`;
    const callbackUrl = `${origin.replace(/\/+$/, "")}/dashboard/buy-now?reference=${encodeURIComponent(reference)}`;

    const auth = await initializeTransaction({
      email: user.email,
      amountPesewas,
      reference,
      callbackUrl,
      metadata: {
        type: "BUY_NOW_CART",
        reference,
        userId: user.id,
        items: validatedItems,
      },
    });

    return NextResponse.json({
      authorizationUrl: auth.authorization_url,
      reference,
      totalAmount: totalGhs,
      itemCount: validatedItems.length,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
