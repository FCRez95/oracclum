import "server-only";

import { NextResponse } from "next/server";
import { taboolaApiBaseUrl } from "@/config/appConfig";
import { internalIntegration } from "./integration-api";
import { verifySession } from "./session";

export function taboolaPathSegment(value: unknown): string {
  if (!(typeof value === "string" || typeof value === "number") || !String(value) || value === "." || value === "..") {
    throw new Error("Missing or invalid Taboola identifier");
  }
  return encodeURIComponent(String(value));
}

export async function proxyTaboola(
  cookie: string | undefined,
  path: (accountId: string) => string,
  data?: unknown
): Promise<NextResponse> {
  const session = await verifySession(cookie);
  if (!session || session.demoMode) return NextResponse.json({ message: "Invalid session" }, { status: 401 });
  const sessionToken = session.accessToken;

  async function send(refresh: boolean) {
    const auth = await internalIntegration("taboola/token", sessionToken, { method: "POST", body: { refresh } });
    if (!auth.ok) {
      const status = auth.status === 403 ? 401 : auth.status;
      return { error: NextResponse.json({ message: "Taboola credentials unavailable" }, { status }) };
    }
    const { accountId, accessToken } = await auth.json();
    if (typeof accountId !== "string" || typeof accessToken !== "string") {
      return { error: NextResponse.json({ message: "Taboola credentials unavailable" }, { status: 502 }) };
    }

    let resource: string;
    try {
      resource = path(accountId);
    } catch {
      return { error: NextResponse.json({ message: "Invalid Taboola identifiers" }, { status: 400 }) };
    }

    const response = await fetch(taboolaApiBaseUrl + resource, {
      method: data === undefined ? "GET" : "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    return { response };
  }

  try {
    let result = await send(false);
    if (result.response?.status === 401) result = await send(true);
    if (result.error) return result.error;
    if (!result.response?.ok) {
      return NextResponse.json({ message: "Taboola request failed" }, { status: result.response?.status ?? 502 });
    }
    return NextResponse.json(await result.response.json(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Taboola request failed" }, { status: 502 });
  }
}
