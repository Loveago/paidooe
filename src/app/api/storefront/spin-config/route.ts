import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront } from "@/lib/storefront";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import {
  getStorefrontSpinConfig,
  isStorefrontSpinEnabled,
  storefrontSpinConfigKey,
  type StorefrontSpinConfig,
} from "@/lib/free-data";

export async function GET() {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const [config, adminSpinEnabled] = await Promise.all([
      getStorefrontSpinConfig(storefront.id),
      isStorefrontSpinEnabled(),
    ]);
    return NextResponse.json({ config, adminSpinEnabled });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const storefront = await requireActiveStorefront(user.id);
    const body = await request.json().catch(() => ({}));

    const adminSpinEnabled = await isStorefrontSpinEnabled();
    if (!adminSpinEnabled && body?.enabled) {
      return NextResponse.json(
        { error: "Spin & Win is currently turned off by administration." },
        { status: 403 }
      );
    }

    const next: StorefrontSpinConfig = {
      enabled: Boolean(body?.enabled),
      distributeEnabled: false,
      ruleMode: "MIN_GB",
      minGbAmount: Math.max(1, Math.min(500, Math.floor(Number(body?.minGbAmount) || 2))),
      requiredOrders: Math.max(1, Math.min(100, Math.floor(Number(body?.requiredOrders) || 1))),
      windowDays: Math.max(1, Math.min(365, Math.floor(Number(body?.windowDays) || 1))),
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
