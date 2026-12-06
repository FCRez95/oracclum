/** @jest-environment node */

import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { backendApiUrl, taboolaApiBaseUrl } from "@/config/appConfig";
import { POST } from "./route";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/sessionSecret", () => ({ getSessionSecret: () => "fixture-secret" }));

describe("Taboola ad updates with a signed session", () => {
  const signedCookie = "fixture-session";
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    jest.mocked(cookies).mockResolvedValue({
      get: () => ({ value: signedCookie }),
    } as unknown as Awaited<ReturnType<typeof cookies>>);
    fetchMock = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => jest.restoreAllMocks());

  function verifyCookieWith(accessToken: string) {
    jest.mocked(jwtVerify).mockResolvedValueOnce({
      key: new Uint8Array(32),
      protectedHeader: { alg: "HS256" },
      payload: {
        accessToken,
        taboolaData: JSON.stringify({ account_id: "fixture-account", access_token: "fixture-taboola-token" }),
      },
    });
  }

  function updateRequest() {
    return new Request("http://localhost/api/taboola/updateTaboolaAdExternal", {
      method: "POST",
      body: JSON.stringify({ campaignTaboolaId: 456, item_id: 123, updateData: { is_active: false } }),
    });
  }

  it("rejects a revoked access token before calling Taboola", async () => {
    verifyCookieWith("revoked-token");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));

    const response = await POST(updateRequest());

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`${backendApiUrl}session/status`, expect.objectContaining({
      cache: "no-store",
      headers: { "x-access-token": "revoked-token" },
    }));
  });

  it("allows the update with an active access token", async () => {
    verifyCookieWith("fresh-token");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetchMock.mockResolvedValueOnce(Response.json({ id: 123 }));

    const response = await POST(updateRequest());

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenLastCalledWith(`${taboolaApiBaseUrl}fixture-account/campaigns/456/items/123/`, expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer fixture-taboola-token" }),
    }));
  });
});
