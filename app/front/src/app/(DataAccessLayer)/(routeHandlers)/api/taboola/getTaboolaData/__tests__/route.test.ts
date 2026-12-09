/** @jest-environment node */

import { NextRequest } from "next/server";
import { backendApiUrl } from "@/config/appConfig";
import { GET } from "../route";

const token = "s1_" + "a".repeat(64);
const endpoint = "http://localhost/api/taboola/getTaboolaData";

describe("GET /api/taboola/getTaboolaData", () => {
  let network: jest.SpiedFunction<typeof fetch>;
  beforeEach(() => { network = jest.spyOn(globalThis, "fetch"); });
  afterEach(() => jest.restoreAllMocks());

  it("requires an authenticated session", async () => {
    const response = await GET(new NextRequest(endpoint));
    expect(response.status).toBe(401);
    expect(network).not.toHaveBeenCalled();
  });

  it("returns only connection status from the backend response", async () => {
    network.mockResolvedValueOnce(Response.json({
      connected: true,
      access_token: "fixture-provider-token",
      client_secret: "fixture-provider-secret",
    }));
    const response = await GET(new NextRequest(endpoint, { headers: { Cookie: "session=" + token } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ connected: true });
    expect(network).toHaveBeenCalledWith(backendApiUrl + "load-taboola-info", expect.objectContaining({
      headers: { "x-access-token": token }, cache: "no-store",
    }));
  });

  it("returns a sanitized backend error", async () => {
    network.mockResolvedValueOnce(Response.json({ detail: "upstream fixture" }, { status: 403 }));
    const response = await GET(new NextRequest(endpoint, { headers: { Authorization: "Bearer " + token } }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ message: "Failed to load Taboola status." });
  });
});
