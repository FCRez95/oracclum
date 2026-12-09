import "server-only";

import { backendApiUrl } from "@/config/appConfig";
import { BACKEND_DEMO_ACCESS_TOKEN, isSessionToken } from "@/lib/session";
import { getClientIp, rateLimit } from "@/utils/rateLimit";

export async function LoginApi(credentials: { email?: unknown; password?: unknown }, headers: Pick<Headers, "get">) {
  const ip = getClientIp({ headers });
  const { allowed, retryAfterMs } = rateLimit(ip + ":/api/auth/login", 5, 15 * 60_000);
  if (!allowed) return { status: 429, retryAfter: Math.ceil(retryAfterMs / 1000) } as const;
  const { email, password } = credentials ?? {};
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) return { status: 400 } as const;

  try {
    const response = await fetch(backendApiUrl + "login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return { status: response.status };
    const data = await response.json().catch(() => null);
    const accessToken: unknown = data?.accessToken;
    if (!isSessionToken(accessToken) && accessToken !== BACKEND_DEMO_ACCESS_TOKEN) return { status: 502 } as const;
    return { status: 200, accessToken } as const;
  } catch {
    return { status: 502 } as const;
  }
}
