import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  getStorefrontSpinConfig,
  storefrontSpinConfigKey,
  type StorefrontSpinConfig,
} from "@/lib/free-data";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const config = await getStorefrontSpinConfig(storefront.id);
    return NextResponse.json({ config });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));

    const next: StorefrontSpinConfig = {
      enabled: Boolean(body?.enabled),
      distributeEnabled: Boolean(body?.distributeEnabled),
      ruleMode: body?.ruleMode === "PERIOD_COUNT" ? "PERIOD_COUNT" : "EVERY_N_ORDERS",
      requiredOrders: Math.max(1, Math.min(100, Math.floor(Number(body?.requiredOrders) || 5))),
      windowDays: Math.max(1, Math.min(365, Math.floor(Number(body?.windowDays) || 7))),
    };

    const key = storefrontSpinConfigKey(storefront.id);
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: JSON.stringify(next) },
      update: { value: JSON.stringify(next) },
    });

    return NextResponse.json({ success: true, config: next });
  } catch (err) {
    return handleRouteError(err);
  }
}
