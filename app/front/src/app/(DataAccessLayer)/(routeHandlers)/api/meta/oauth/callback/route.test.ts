/** @jest-environment node */

import { NextRequest } from "next/server";
import { backendApiUrl } from "@/config/appConfig";
import { createMetaOauthState, META_OAUTH_STATE_COOKIE } from "@/lib/metaOauth";
import { GET } from "./route";

const sessionToken = "s1_" + "b".repeat(64);
const sessionProfile = {
  userData: { id: 7, name: "Fixture", email: "fixture@example.com", user_type: "trial", allow_clicks: true, cpfcnpj: "", phone: "" },
  contract: { id_user: 7, contract_signed: true },
};

function callback(state: string, session = sessionToken) {
  const query = new URLSearchParams({ code: "fixture-authorization-code", state });
  return new NextRequest("http://localhost/api/meta/oauth/callback?" + query, {
    headers: { Cookie: "session=" + session + "; " + META_OAUTH_STATE_COOKIE + "=" + state },
  });
}

describe("Meta OAuth credential handoff", () => {
  let network: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    jest.replaceProperty(process, "env", {
      ...process.env, SESSION_SECRET: "fixture-session-secret", INTERNAL_INTEGRATIONS_SECRET: "fixture-service-secret",
      FB_APP_ID: "fixture-app-id", FB_APP_SECRET: "fixture-app-secret",
    });
    network = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => jest.restoreAllMocks());

  it("saves the authorization on the backend without sending a Meta token to the browser", async () => {
    const state = createMetaOauthState(sessionToken);
    network
      .mockResolvedValueOnce(Response.json(sessionProfile))
      .mockResolvedValueOnce(Response.json({ access_token: "fixture-short-lived-meta-token" }))
      .mockResolvedValueOnce(Response.json({ access_token: "fixture-long-lived-meta-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const response = await GET(callback(state));
    expect(response.headers.get("location")).toContain("meta_success=true");
    expect(response.headers.get("location")).not.toContain("fixture-long-lived-meta-token");
    expect(response.headers.get("set-cookie")).not.toContain("fixture-long-lived-meta-token");
    expect(network).toHaveBeenLastCalledWith(backendApiUrl + "internal/integrations/meta/pending", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ accessToken: "fixture-long-lived-meta-token" }),
      headers: expect.objectContaining({
        "x-access-token": sessionToken,
        "x-internal-integrations-secret": "fixture-service-secret",
      }),
    }));
  });

  it("rejects authorization started under a previous session before exchanging the code", async () => {
    network.mockResolvedValueOnce(Response.json(sessionProfile));
    const response = await GET(callback(createMetaOauthState(sessionToken), "s1_" + "c".repeat(64)));
    expect(response.headers.get("location")).toContain("meta_error=oauth_failed");
    expect(network).toHaveBeenCalledTimes(1);
  });
});
