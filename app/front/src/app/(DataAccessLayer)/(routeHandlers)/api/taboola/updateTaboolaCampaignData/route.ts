import { NextRequest, NextResponse } from "next/server";
import { proxyTaboola, taboolaPathSegment } from "@/lib/taboola-proxy";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const campaignId = searchParams.get("campaignId");
  const subAccount = searchParams.get("subAccount");
  const update = await request.json().catch(() => null);
  if (!update || typeof update !== "object" || Array.isArray(update)) {
    return NextResponse.json({ message: "Invalid Taboola update" }, { status: 400 });
  }
  return proxyTaboola(request.cookies.get(SESSION_COOKIE)?.value,
    id => taboolaPathSegment(subAccount || id) + "/campaigns/" + taboolaPathSegment(campaignId), update);
}
