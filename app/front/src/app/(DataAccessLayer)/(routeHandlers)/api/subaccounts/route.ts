import { NextRequest } from "next/server";
import { proxyTaboola, taboolaPathSegment } from "@/lib/taboola-proxy";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest) {
  return proxyTaboola(request.cookies.get(SESSION_COOKIE)?.value, id => taboolaPathSegment(id) + "/advertisers");
}
