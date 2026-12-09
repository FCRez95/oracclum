/** @jest-environment node */

import { LoginApi } from "../callLoginApi";
import { backendApiUrl } from "@/config/appConfig";
import { rateLimit } from "@/utils/rateLimit";

jest.mock("@/utils/rateLimit", () => ({ getClientIp: () => "fixture-ip", rateLimit: jest.fn() }));

const credentials = { email: "fixture@example.com", password: "FixturePassword1!" };
const accessToken = "s1_" + "a".repeat(64);
const headers = new Headers();

describe("LoginApi", () => {
  let network: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    jest.mocked(rateLimit).mockReturnValue({ allowed: true, remaining: 4, retryAfterMs: 0 });
    network = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => jest.restoreAllMocks());

  it("accepts an opaque session issued by the backend", async () => {
    network.mockResolvedValueOnce(Response.json({ accessToken }));
    await expect(LoginApi(credentials, headers)).resolves.toEqual({ status: 200, accessToken });
    expect(network).toHaveBeenCalledWith(backendApiUrl + "login", expect.objectContaining({
      method: "POST", body: JSON.stringify(credentials), cache: "no-store", redirect: "error",
    }));
  });

  it("rejects a legacy or malformed backend session token", async () => {
    network.mockResolvedValueOnce(Response.json({ accessToken: "legacy.jwt.fixture" }));
    await expect(LoginApi(credentials, headers)).resolves.toEqual({ status: 502 });
  });

  it("reduces backend login errors to a status", async () => {
    network.mockResolvedValueOnce(Response.json({ message: "backend detail" }, { status: 401 }));
    await expect(LoginApi(credentials, headers)).resolves.toEqual({ status: 401 });
  });

  it("handles network failures", async () => {
    network.mockRejectedValueOnce(new Error("fixture failure"));
    await expect(LoginApi(credentials, headers)).resolves.toEqual({ status: 502 });
  });

  it("enforces the login rate limit before accessing the backend", async () => {
    jest.mocked(rateLimit).mockReturnValueOnce({ allowed: false, remaining: 0, retryAfterMs: 2100 });
    await expect(LoginApi(credentials, headers)).resolves.toEqual({ status: 429, retryAfter: 3 });
    expect(network).not.toHaveBeenCalled();
  });
});
