import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { settingsSchema } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { handleRouteError } from "@/lib/api-helpers";

export async function GET() {
  try {
    await requireAdmin();
    const settings = await prisma.systemSetting.findMany();
    const map: Record<string, string> = {};
    for (const s of settings) map[s.key] = s.value;
    return NextResponse.json({ settings: map });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const input = settingsSchema.parse(body);

    // Network availability maps are managed exclusively by PATCH /api/admin/settings/networks
    // so saving general settings never overwrites a recent network toggle with stale state.
    const PROTECTED_KEYS = new Set(["enabled_networks_map", "disabled_networks_reasons_map"]);
    const entries = Object.entries(input).filter(
      ([key, value]) => value !== undefined && !PROTECTED_KEYS.has(key)
    );
    if (entries.length > 0) {
      await prisma.$transaction(
        entries.map(([key, value]) => {
          const strValue = String(value);
          return prisma.systemSetting.upsert({
            where: { key },
            update: { value: strValue },
            create: { key, value: strValue },
          });
        })
      );
    }

    const auditSafeInput: Record<string, unknown> = { ...input };
    if (typeof auditSafeInput.paystack_secret_key === "string" && auditSafeInput.paystack_secret_key) {
      auditSafeInput.paystack_secret_key = auditSafeInput.paystack_secret_key.length <= 8
        ? "********"
        : `${auditSafeInput.paystack_secret_key.slice(0, 4)}...${auditSafeInput.paystack_secret_key.slice(-4)}`;
    }
    for (const secretKey of [
      "moolre_public_key",
      "moolre_private_key",
      "moolre_webhook_secret",
      "ghconnect_api_key",
      "bigwindata_webhook_secret",
      "bigwin_telecel_api_key",
    ]) {
      const val = auditSafeInput[secretKey];
      if (typeof val === "string" && val) {
        auditSafeInput[secretKey] = val.length <= 8
          ? "********"
          : `${val.slice(0, 4)}...${val.slice(-4)}`;
      }
    }
    if (typeof auditSafeInput.brevo_api_key === "string" && auditSafeInput.brevo_api_key) {
      auditSafeInput.brevo_api_key = auditSafeInput.brevo_api_key.length <= 8
        ? "********"
        : `${auditSafeInput.brevo_api_key.slice(0, 4)}...${auditSafeInput.brevo_api_key.slice(-4)}`;
    }
    if (typeof auditSafeInput.arkesel_api_key === "string" && auditSafeInput.arkesel_api_key) {
      auditSafeInput.arkesel_api_key = auditSafeInput.arkesel_api_key.length <= 8
        ? "********"
        : `${auditSafeInput.arkesel_api_key.slice(0, 4)}...${auditSafeInput.arkesel_api_key.slice(-4)}`;
    }
    if (typeof auditSafeInput.bigwindata_api_key === "string" && auditSafeInput.bigwindata_api_key) {
      auditSafeInput.bigwindata_api_key = auditSafeInput.bigwindata_api_key.length <= 8
        ? "********"
        : `${auditSafeInput.bigwindata_api_key.slice(0, 4)}...${auditSafeInput.bigwindata_api_key.slice(-4)}`;
    }
    if (typeof auditSafeInput.topupgh_api_key === "string" && auditSafeInput.topupgh_api_key) {
      auditSafeInput.topupgh_api_key = auditSafeInput.topupgh_api_key.length <= 8
        ? "********"
        : `${auditSafeInput.topupgh_api_key.slice(0, 4)}...${auditSafeInput.topupgh_api_key.slice(-4)}`;
    }
    if (typeof auditSafeInput.topupgh_api_secret === "string" && auditSafeInput.topupgh_api_secret) {
      auditSafeInput.topupgh_api_secret = auditSafeInput.topupgh_api_secret.length <= 8
        ? "********"
        : `${auditSafeInput.topupgh_api_secret.slice(0, 4)}...${auditSafeInput.topupgh_api_secret.slice(-4)}`;
    }
    if (typeof auditSafeInput.tskconnect_api_key === "string" && auditSafeInput.tskconnect_api_key) {
      auditSafeInput.tskconnect_api_key = auditSafeInput.tskconnect_api_key.length <= 8
        ? "********"
        : `${auditSafeInput.tskconnect_api_key.slice(0, 4)}...${auditSafeInput.tskconnect_api_key.slice(-4)}`;
    }
    if (typeof auditSafeInput.tskconnect_webhook_secret === "string" && auditSafeInput.tskconnect_webhook_secret) {
      auditSafeInput.tskconnect_webhook_secret = "********";
    }

    await recordAudit({
      userId: actor.id,
      actorLabel: actor.email,
      action: "settings.update",
      target: "settings",
      newValue: JSON.stringify(auditSafeInput),
    });

    const settings = await prisma.systemSetting.findMany();
    const map: Record<string, string> = {};
    for (const s of settings) map[s.key] = s.value;
    return NextResponse.json({ settings: map });
  } catch (err) {
    return handleRouteError(err);
  }
}
