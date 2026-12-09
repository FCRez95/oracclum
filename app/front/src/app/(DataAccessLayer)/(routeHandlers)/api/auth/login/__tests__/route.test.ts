/** @jest-environment node */

import { NextRequest } from "next/server";
import { LoginApi } from "@/app/(DataAccessLayer)/(appServices)/callLoginApi";
import { POST } from "../route";

jest.mock("@/app/(DataAccessLayer)/(appServices)/callLoginApi", () => ({ LoginApi: jest.fn() }));

const credentials = { email: "fixture@example.com", password: "FixturePassword1!" };
const accessToken = "s1_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function request() {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials),
  });
}

describe("POST /api/auth/login", () => {
  it("sets only the opaque session identifier in an HttpOnly cookie", async () => {
    jest.mocked(LoginApi).mockResolvedValueOnce({ status: 200, accessToken });
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(response.cookies.get("session")).toMatchObject({ value: accessToken, httpOnly: true, sameSite: "lax" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ success: true });
  });

  it("rejects invalid credentials without setting a session", async () => {
    jest.mocked(LoginApi).mockResolvedValueOnce({ status: 401 });
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(response.cookies.get("session")).toBeUndefined();
    expect(await response.json()).toEqual({ message: "Invalid login credentials." });
  });

  it("reports the retry delay when rate-limited", async () => {
    jest.mocked(LoginApi).mockResolvedValueOnce({ status: 429, retryAfter: 20 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("20");
  });
});
