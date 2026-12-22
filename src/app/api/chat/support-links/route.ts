import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: { in: ["support_whatsapp", "support_whatsapp_channel_url"] },
    },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value.trim()]));

  return NextResponse.json({
    whatsappNumber: map.get("support_whatsapp") || "",
    whatsappChannelUrl: map.get("support_whatsapp_channel_url") || "",
  });
}
