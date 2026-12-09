import "server-only";

import { cookies } from "next/headers";
import { createDemoSessionToken, SESSION_COOKIE, SESSION_DURATION_MS } from "@/lib/session";
import { getSessionCookieOptions } from "@/lib/sessionCookie";
import { FRONTEND_DEMO_MODE } from "./demoMode";

export async function createDemoSession() {
  const store = await cookies();
  store.set(SESSION_COOKIE, createDemoSessionToken(FRONTEND_DEMO_MODE), getSessionCookieOptions(new Date(Date.now() + SESSION_DURATION_MS)));
  store.delete("meta_oauth_token");
}
