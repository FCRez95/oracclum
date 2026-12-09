/** @jest-environment node */

import { NextRequest } from "next/server";
import { backendApiUrl, taboolaApiBaseUrl } from "@/config/appConfig";
import { POST } from "./route";

const sessionId = "s1_" + "a".repeat(64);

function request(cookie = sessionId) {
  return new NextRequest("http://localhost/api/taboola/updateTaboolaAdExternal", {
    method: "POST",
    headers: { Cookie: "session=" + cookie },
    body: JSON.stringify({ campaignTaboolaId: 456, item_id: 123, updateData: { is_active: false } }),
  });
}

describe("Taboola ad updates with an opaque session", () => {
  let network: jest.SpiedFunction<typeof fetch>;
  const backend = backendApiUrl + "internal/integrations/taboola/token";
  const provider = taboolaApiBaseUrl + "fixture-account/campaigns/456/items/123/";

  beforeEach(() => {
    jest.replaceProperty(process, "env", { ...process.env, INTERNAL_INTEGRATIONS_SECRET: "fixture-service-secret" });
    network = jest.spyOn(globalThis, "fetch");
  });
  afterEach(() => jest.restoreAllMocks());

  it("rejects a legacy browser cookie without calling the backend or provider", async () => {
    expect((await POST(request("legacy.jwt.fixture"))).status).toBe(401);
    expect(network).not.toHaveBeenCalled();
  });

  it("rejects a revoked session before calling Taboola", async () => {
    network.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await POST(request())).status).toBe(401);
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith(backend, expect.objectContaining({
      cache: "no-store",
      headers: expect.objectContaining({
        "x-access-token": sessionId,
        "x-internal-integrations-secret": "fixture-service-secret",
      }),
    }));
  });

  it("refreshes an expired provider token server-side and returns only the ad update result", async () => {
    network
      .mockResolvedValueOnce(Response.json({ accountId: "fixture-account", accessToken: "expired-provider-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ accountId: "fixture-account", accessToken: "fresh-provider-token" }))
      .mockResolvedValueOnce(Response.json({ id: 123 }));

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 123 });
    expect(network).toHaveBeenNthCalledWith(3, backend, expect.objectContaining({ body: '{"refresh":true}' }));
    expect(network).toHaveBeenLastCalledWith(provider, expect.objectContaining({
      method: "POST", headers: expect.objectContaining({ Authorization: "Bearer fresh-provider-token" }),
    }));
  });
});
