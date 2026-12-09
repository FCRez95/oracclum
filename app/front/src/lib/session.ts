import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { backendApiUrl } from "@/config/appConfig";
import { getDemoSessionProfile } from "@/demo/demoData";
import { BACKEND_DEMO_MODE, FRONTEND_DEMO_ACCESS_TOKEN, FRONTEND_DEMO_MODE, type DemoMode } from "@/demo/demoMode";
import { getSessionSecret, requireSessionSecret } from "./sessionSecret";

export const SESSION_COOKIE = "session";
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
export const BACKEND_DEMO_ACCESS_TOKEN = "backend-demo-access-token";

export interface SessionIdentity {
  accessToken: string;
  demoMode?: DemoMode;
}

export interface AccountProfile {
  id: number;
  name: string;
  email: string;
  user_type: string;
  allow_clicks: boolean;
  cpfcnpj: string;
  phone: string;
}

export interface SessionProfile {
  userData: AccountProfile;
  contract: { id_user: number; contract_signed: boolean; signed_at?: string | null };
}

export type SessionData = SessionIdentity & SessionProfile;

export const isSessionToken = (token: unknown): token is `s1_${string}` =>
  typeof token === "string" && /^s1_[a-f0-9]{64}$/.test(token);

export function createDemoSessionToken(mode: DemoMode): string {
  const payload = ["d1", mode, String(Date.now() + SESSION_DURATION_MS), randomBytes(32).toString("hex")].join(".");
  const signature = createHmac("sha256", requireSessionSecret()).update(payload).digest("hex");
  return payload + "." + signature;
}

export async function verifySession(token: string | undefined): Promise<SessionIdentity | null> {
  if (isSessionToken(token)) return { accessToken: token };
  if (!token) return null;

  const [version, mode, expires, nonce, signature, extra] = token.split(".");
  const key = getSessionSecret();
  if (!key || version !== "d1" || (mode !== FRONTEND_DEMO_MODE && mode !== BACKEND_DEMO_MODE) ||
    !/^\d+$/.test(expires) || Number(expires) <= Date.now() ||
    !/^[a-f0-9]{64}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature) || extra !== undefined) return null;

  const expected = createHmac("sha256", key).update([version, mode, expires, nonce].join(".")).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return null;

  return {
    accessToken: mode === FRONTEND_DEMO_MODE ? FRONTEND_DEMO_ACCESS_TOKEN : BACKEND_DEMO_ACCESS_TOKEN,
    demoMode: mode,
  };
}

export async function verifyActiveSession(token: string | undefined): Promise<SessionData | null> {
  const session = await verifySession(token);
  if (!session) return null;
  if (session.demoMode === FRONTEND_DEMO_MODE) return { ...getDemoSessionProfile(), ...session };

  try {
    const response = await fetch(backendApiUrl + "session", {
      cache: "no-store",
      headers: { "x-access-token": session.accessToken },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const profile: SessionProfile = await response.json();
    const { id, name, email, user_type, allow_clicks, cpfcnpj, phone } = profile.userData;
    const { id_user, contract_signed, signed_at } = profile.contract;
    return {
      ...session,
      userData: { id, name, email, user_type, allow_clicks, cpfcnpj, phone },
      contract: { id_user, contract_signed, signed_at },
    };
  } catch {
    return null;
  }
}
