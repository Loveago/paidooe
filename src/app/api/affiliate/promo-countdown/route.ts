import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";

const KEY_PREFIX = "affiliate_promo_countdown:";

interface AffiliateCountdown {
  enabled: boolean;
  title: string;
  subtitle: string;
  endsAt: string | null;
}

const DEFAULT_CFG: AffiliateCountdown = {
  enabled: false,
  title: "Limited Time Promo!",
  subtitle: "",
  endsAt: null,
};

async function getConfig(agentId: string): Promise<AffiliateCountdown> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: `${KEY_PREFIX}${agentId}` },
    select: { value: true },
  });
  if (!row?.value) return DEFAULT_CFG;
  try {
    const p = JSON.parse(row.value);
    return {
      enabled: Boolean(p?.enabled),
      title: String(p?.title || DEFAULT_CFG.title).slice(0, 120),
      subtitle: String(p?.subtitle || "").slice(0, 300),
      endsAt: p?.endsAt ? String(p.endsAt) : null,
    };
  } catch {
    return DEFAULT_CFG;
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const scope = new URL(request.url).searchParams.get("scope");

    if (scope === "upline") {
      const me = await prisma.user.findUnique({
        where: { id: user.id },
        select: { referredById: true },
      });
      if (!me?.referredById) {
        return NextResponse.json({ countdown: null });
      }
      const cfg = await getConfig(me.referredById);
      if (!cfg.enabled || !cfg.endsAt) {
        return NextResponse.json({ countdown: null });
      }
      return NextResponse.json({ countdown: cfg });
    }

    const countdown = await getConfig(user.id);
    return NextResponse.json({ countdown });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => ({}));
    const next: AffiliateCountdown = {
      enabled: Boolean(body?.enabled),
      title: String(body?.title || DEFAULT_CFG.title).trim().slice(0, 120) || DEFAULT_CFG.title,
      subtitle: String(body?.subtitle || "").trim().slice(0, 300),
      endsAt: body?.endsAt ? String(body.endsAt) : null,
    };
    const key = `${KEY_PREFIX}${user.id}`;
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: JSON.stringify(next) },
      update: { value: JSON.stringify(next) },
    });
    return NextResponse.json({ success: true, countdown: next });
  } catch (err) {
    return handleRouteError(err);
  }
}
