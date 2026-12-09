import { NextRequest, NextResponse } from "next/server";
import { LoginApi } from "@/app/(DataAccessLayer)/(appServices)/callLoginApi";
import { sessionCookieValue } from "@/app/(DataAccessLayer)/(appServices)/calls/createSession/callCreateSession";
import { SESSION_COOKIE, SESSION_DURATION_MS } from "@/lib/session";
import { getSessionCookieOptions } from "@/lib/sessionCookie";
import { upstreamErrorResponse } from "@/app/(DataAccessLayer)/(routeHandlers)/api/errorResponses";

export async function POST(request: NextRequest) {
  const credentials = await request.json().catch(() => null);
  const result = await LoginApi(credentials, request.headers);

  if ("retryAfter" in result && result.retryAfter !== undefined) {
    return NextResponse.json(
      { error: "Too many requests", retryAfter: result.retryAfter },
      { status: 429, headers: { "Retry-After": String(result.retryAfter) } }
    );
  }
  if (!result.accessToken) {
    return upstreamErrorResponse(result.status < 500 ? "Invalid login credentials." : "Unable to complete login.", result.status);
  }

  const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, sessionCookieValue(result.accessToken), getSessionCookieOptions(new Date(Date.now() + SESSION_DURATION_MS)));
  response.cookies.delete("meta_oauth_token");
  return response;
}
