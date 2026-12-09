import { NextRequest } from "next/server";
import { proxyTaboola, taboolaPathSegment } from "@/lib/taboola-proxy";
import { SESSION_COOKIE } from "@/lib/session";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const campaignId = searchParams.get("campaignId");
  const subAccount = searchParams.get("subAccount");
  return proxyTaboola(request.cookies.get(SESSION_COOKIE)?.value,
    id => taboolaPathSegment(subAccount || id) + "/campaigns/" + taboolaPathSegment(campaignId));
}
