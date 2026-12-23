import { NextRequest, NextResponse } from "next/server";
import { getAllBroadcastAds, saveAllBroadcastAds } from "@/lib/broadcast-ads";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id) return NextResponse.json({ ok: false }, { status: 400 });

    const list = await getAllBroadcastAds();
    const idx = list.findIndex((a) => a.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], viewsCount: (list[idx].viewsCount || 0) + 1 };
      await saveAllBroadcastAds(list);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
