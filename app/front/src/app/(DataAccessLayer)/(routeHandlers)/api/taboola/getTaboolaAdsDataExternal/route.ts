import { NextRequest } from "next/server";
import { proxyTaboola, taboolaPathSegment } from "@/lib/taboola-proxy";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest) {
  const { campaignTaboolaId, subAccount } = await request.json().catch(() => ({})) ?? {};
  return proxyTaboola(request.cookies.get(SESSION_COOKIE)?.value,
    id => taboolaPathSegment(subAccount || id) + "/campaigns/" + taboolaPathSegment(campaignTaboolaId) + "/items");
}
