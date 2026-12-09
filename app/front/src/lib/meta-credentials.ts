import "server-only";

import { metaApiVersion } from "@/config/appConfig";
import { internalIntegration } from "./integration-api";

export async function getMetaCredential(sessionToken: string): Promise<{ accessToken: string; accountIds: string[] } | null> {
  const response = await internalIntegration("meta/token", sessionToken);
  if (!response.ok) return null;

  const data = await response.json();
  if (typeof data.accessToken !== "string" || !Array.isArray(data.accountIds)) return null;
  return { accessToken: data.accessToken, accountIds: data.accountIds.map(String) };
}

export function metaGraphRequest(path: string, accessToken: string, request: RequestInit = {}) {
  return fetch("https://graph.facebook.com/" + metaApiVersion + "/" + path, {
    ...request,
    headers: { Authorization: "Bearer " + accessToken, ...request.headers },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
}
