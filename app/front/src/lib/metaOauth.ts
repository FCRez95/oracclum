import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireSessionSecret } from "./sessionSecret";

export const META_OAUTH_STATE_COOKIE = "meta_oauth_state";
export const META_OAUTH_STATE_SECONDS = 5 * 60;

function signState(payload: string, sessionToken: string) {
  return createHmac("sha256", requireSessionSecret()).update("meta-oauth:" + sessionToken + ":" + payload).digest();
}

export function createMetaOauthState(sessionToken: string): string {
  const expires = Date.now() + META_OAUTH_STATE_SECONDS * 1000;
  const payload = expires + "." + randomBytes(32).toString("hex");
  return payload + "." + signState(payload, sessionToken).toString("hex");
}

export function verifyMetaOauthState(state: string | null, storedState: string | undefined, sessionToken: string): boolean {
  if (!state || state !== storedState) return false;
  const [expires, nonce, signature, extra] = state.split(".");
  if (!/^\d+$/.test(expires) || Number(expires) <= Date.now() ||
    !/^[a-f0-9]{64}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature) || extra !== undefined) return false;

  return timingSafeEqual(signState(expires + "." + nonce, sessionToken), Buffer.from(signature, "hex"));
}
