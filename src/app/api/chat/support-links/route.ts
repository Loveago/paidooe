import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await prisma.systemSetting.findMany({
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
  });
  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));

  return NextResponse.json({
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
