import { NextRequest, NextResponse } from "next/server";
import {
  getActiveBroadcastAdsForPlacement,
  type BroadcastPlacement,
} from "@/lib/broadcast-ads";

export const dynamic = "force-dynamic";

const VALID_PLACEMENTS: BroadcastPlacement[] = [
  "AGENT_DASHBOARD",
  "AGENT_STORE",
  "SUB_AGENT_DASHBOARD",
  "SUB_AGENT_STORE",
];

export async function GET(request: NextRequest) {
  const raw = (request.nextUrl.searchParams.get("placement") || "").toUpperCase();
  if (!VALID_PLACEMENTS.includes(raw as BroadcastPlacement)) {
    return NextResponse.json({ broadcasts: [] });
  }
  const broadcasts = await getActiveBroadcastAdsForPlacement(raw as BroadcastPlacement);
  return NextResponse.json({ broadcasts });
}
