import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function toWhatsappHref(raw: string | null | undefined): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  const normalized =
    digits.startsWith("0") && digits.length === 10
      ? `233${digits.slice(1)}`
      : digits;
  return `https://wa.me/${normalized}`;
}

export async function GET() {
  const [rows, currentUser] = await Promise.all([
    prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "support_whatsapp",
            "support_whatsapp_chat_enabled",
            "support_whatsapp_channel_url",
            "support_whatsapp_channel_enabled",
            "support_telegram_url",
            "support_telegram_enabled",
            "support_live_chat_enabled",
            "payment_unavailable_redirect",
          ],
        },
      },
      select: { key: true, value: true },
    }),
    getCurrentUser().catch(() => null),
  ]);
  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));

  // Sub-agents (Tier 1/2/3) must contact their direct upline agent/sub-agent,
  // never the main-site admin contact.
  if (currentUser?.referredById) {
    const upline = await prisma.user.findUnique({
      where: { id: currentUser.referredById },
      select: {
        name: true,
        phone: true,
        whatsappNumber: true,
        storefront: {
          select: {
            whatsappGroupLink: true,
            whatsapp: true,
            phone: true,
          },
        },
      },
    });

    // Always prefer the agent's direct WhatsApp number over a WhatsApp channel/group link
    const rawDirectNumber =
      upline?.storefront?.whatsapp?.trim() ||
      upline?.whatsappNumber?.trim() ||
      upline?.storefront?.phone?.trim() ||
      upline?.phone?.trim() ||
      "";
    const uplineContactUrl = toWhatsappHref(rawDirectNumber);

    return NextResponse.json({
      isSubAgent: true,
      uplineName: upline?.name || "Your Agent",
      uplineContactUrl,
      whatsappNumber: "",
      whatsappChatEnabled: false,
      whatsappChannelUrl: "",
      whatsappChannelEnabled: false,
      telegramUrl: "",
      telegramEnabled: false,
      liveChatEnabled: false,
      unavailableRedirectChannel: "whatsapp",
    });
  }

  return NextResponse.json({
    isSubAgent: false,
    uplineName: "",
    uplineContactUrl: "",
    whatsappNumber: map.get("support_whatsapp") || "",
    whatsappChatEnabled: map.get("support_whatsapp_chat_enabled") !== "false",
    whatsappChannelUrl: map.get("support_whatsapp_channel_url") || "",
    whatsappChannelEnabled: map.get("support_whatsapp_channel_enabled") !== "false",
    telegramUrl: map.get("support_telegram_url") || "",
    telegramEnabled: map.get("support_telegram_enabled") === "true",
    liveChatEnabled: map.get("support_live_chat_enabled") !== "false",
    unavailableRedirectChannel:
      map.get("payment_unavailable_redirect") === "telegram" ? "telegram" : "whatsapp",
  });
}
