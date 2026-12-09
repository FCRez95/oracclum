import "server-only";

import { cookies } from "next/headers";
import { BACKEND_DEMO_ACCESS_TOKEN, createDemoSessionToken, isSessionToken, SESSION_COOKIE, SESSION_DURATION_MS } from "@/lib/session";
import { getSessionCookieOptions } from "@/lib/sessionCookie";
import { BACKEND_DEMO_MODE } from "@/demo/demoMode";

export function sessionCookieValue(accessToken: string): string {
  if (accessToken === BACKEND_DEMO_ACCESS_TOKEN) return createDemoSessionToken(BACKEND_DEMO_MODE);
  if (!isSessionToken(accessToken)) throw new Error("Invalid session identifier");
  return accessToken;
}

export async function createSession(accessToken: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, sessionCookieValue(accessToken), getSessionCookieOptions(new Date(Date.now() + SESSION_DURATION_MS)));
  store.delete("meta_oauth_token");
}
