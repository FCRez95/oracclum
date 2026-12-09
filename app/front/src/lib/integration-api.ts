import "server-only";

import { backendApiUrl } from "@/config/appConfig";

export type IntegrationRequest = { method?: "GET" | "POST"; body?: unknown };

export function backendIntegration(path: string, accessToken: string, request: IntegrationRequest = {}, serviceSecret?: string) {
  return fetch(backendApiUrl + path, {
    method: request.method ?? "GET",
    headers: {
      "x-access-token": accessToken,
      ...(request.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(serviceSecret ? { "x-internal-integrations-secret": serviceSecret } : {}),
    },
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
}

export function internalIntegration(path: string, accessToken: string, request?: IntegrationRequest) {
  const secret = process.env.INTERNAL_INTEGRATIONS_SECRET;
  if (!secret) return Promise.resolve(new Response(null, { status: 503 }));
  return backendIntegration("internal/integrations/" + path, accessToken, request, secret);
}
