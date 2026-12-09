import { NextRequest, NextResponse } from "next/server";
import { backendIntegration } from "@/lib/integration-api";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { isFrontendMockDemoSession } from "@/demo/demoMode";
import { upstreamErrorResponse } from "@/app/(DataAccessLayer)/(routeHandlers)/api/errorResponses";

export async function GET(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (isFrontendMockDemoSession(session)) return NextResponse.json({ connected: true });
  const accessToken = session?.accessToken ?? request.headers.get("authorization")?.split(" ")[1];
  if (!accessToken) return upstreamErrorResponse("Authorization token is missing.", 401);

  try {
    const response = await backendIntegration("load-taboola-info", accessToken);
    if (!response.ok) return upstreamErrorResponse("Failed to load Taboola status.", response.status);
    const data = response.status === 204 ? null : await response.json();
    return NextResponse.json({ connected: data?.connected === true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return upstreamErrorResponse("Failed to load Taboola status.", 502);
  }
}
