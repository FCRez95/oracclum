import { NextRequest, NextResponse } from "next/server";
import { proxyTaboola, taboolaPathSegment } from "@/lib/taboola-proxy";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest) {
  const { campaignTaboolaId, item_id, updateData, subAccount } = await request.json().catch(() => ({})) ?? {};
  if (!updateData || typeof updateData !== "object" || Array.isArray(updateData)) {
    return NextResponse.json({ message: "Invalid Taboola update" }, { status: 400 });
  }
  return proxyTaboola(request.cookies.get(SESSION_COOKIE)?.value,
    id => taboolaPathSegment(subAccount || id) + "/campaigns/" + taboolaPathSegment(campaignTaboolaId) + "/items/" + taboolaPathSegment(item_id) + "/",
    updateData);
}
