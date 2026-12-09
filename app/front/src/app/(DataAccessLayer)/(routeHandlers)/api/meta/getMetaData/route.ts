import { NextRequest, NextResponse } from "next/server";
import { backendIntegration } from "@/lib/integration-api";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { isFrontendMockDemoSession } from "@/demo/demoMode";
import { getDemoMetaAdAccounts } from "@/demo/demoData";
import { upstreamErrorResponse } from "@/app/(DataAccessLayer)/(routeHandlers)/api/errorResponses";

export async function GET(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (isFrontendMockDemoSession(session)) {
    const allowed_accounts = getDemoMetaAdAccounts().map(({ account_id, name }) => ({ account_id, name }));
    return NextResponse.json({ success: true, data: { connected: true, allowed_accounts } });
  }
  const accessToken = session?.accessToken ?? request.headers.get("authorization")?.split(" ")[1];
  if (!accessToken) return upstreamErrorResponse("Authorization token is missing.", 401);

  try {
    const response = await backendIntegration("load-meta-info", accessToken);
    if (!response.ok) return upstreamErrorResponse("Failed to load Meta status.", response.status);
    const data = response.status === 204 ? null : await response.json();
    const allowed_accounts = Array.isArray(data?.allowed_accounts)
      ? data.allowed_accounts.map(({ account_id, name }: { account_id: string; name: string }) => ({ account_id, name }))
      : [];
    return NextResponse.json({ success: true, data: { connected: data?.connected === true, allowed_accounts } }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return upstreamErrorResponse("Failed to load Meta status.", 502);
  }
}
