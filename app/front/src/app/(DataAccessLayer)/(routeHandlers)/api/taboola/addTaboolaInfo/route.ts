import { NextRequest, NextResponse } from "next/server";
import { backendIntegration } from "@/lib/integration-api";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { isFrontendMockDemoSession } from "@/demo/demoMode";
import { upstreamErrorResponse } from "@/app/(DataAccessLayer)/(routeHandlers)/api/errorResponses";

export async function POST(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (isFrontendMockDemoSession(session)) return NextResponse.json({ success: true, data: { connected: true } });
  const accessToken = session?.accessToken ?? request.headers.get("authorization")?.split(" ")[1];
  if (!accessToken) return upstreamErrorResponse("Authorization token is missing.", 401);

  try {
    const { accountId, clientId, clientSecret } = await request.json();
    const response = await backendIntegration("add-taboola-info", accessToken, {
      method: "POST",
      body: { accountId, clientId, clientSecret },
    });
    if (!response.ok) return upstreamErrorResponse("Failed to update Taboola integration data.", response.status);
    return NextResponse.json({ success: true, data: { connected: true } });
  } catch {
    return upstreamErrorResponse("Failed to update Taboola integration data.", 502);
  }
}
