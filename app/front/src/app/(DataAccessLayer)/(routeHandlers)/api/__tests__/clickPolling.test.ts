/** @jest-environment node */

import { NextRequest } from "next/server";
import { GET as loadTaboolaClick } from "../campaign/loadClickByClickID/route";
import { GET as loadMetaClick } from "../click-meta/[id_click]/route";

jest.mock("@/lib/session", () => ({
  verifySession: jest.fn().mockResolvedValue({ accessToken: "fixture-access-token" }),
}));

function pollingRequest(path: string) {
  return new NextRequest(`http://localhost${path}`, {
    headers: { cookie: "session=fixture-session" },
  });
}

afterEach(() => jest.restoreAllMocks());

test.each([
  {
    provider: "Taboola",
    poll: () => loadTaboolaClick(pollingRequest("/api/campaign/loadClickByClickID?campaign_id=1&id_click=fixture")),
  },
  {
    provider: "Meta",
    poll: () => loadMetaClick(pollingRequest("/api/click-meta/fixture"), {
      params: Promise.resolve({ id_click: "fixture" }),
    }),
  },
])("preserves the $provider pending-click response for an unavailable click", async ({ poll }) => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(global, "fetch").mockResolvedValue(Response.json({ error: "Click not found" }, { status: 404 }));

  expect((await poll()).status).toBe(412);
});
