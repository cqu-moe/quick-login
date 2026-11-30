import { beforeEach, describe, expect, it, vi } from "vitest";
import { snapshot, response } from "../test/protocol-fixtures";
import { readLocalState, updateLocalState, updateLocalStateWith } from "./storage";
import { installChromeFake } from "../test/chrome-fake";
import { authorizedFetch, clearDeviceAuthorization, loginInteractive } from "./auth";

const stableResource = "https://auth.cqu.moe/api/auth";

const deviceStatus = { centralUserId: "central-user-a", deviceId: "device-a", snapshot: snapshot() };


beforeEach(() => {
  installChromeFake();
  vi.stubGlobal("fetch", vi.fn());
});

describe("device authorization", () => {
  it("requires explicit resume for an existing device whose tokens are missing",async()=>{
    await updateLocalState(state=>({...state,deviceId:"existing-device",authorization:"reconnect_required"}));
    const launch=vi.spyOn(chrome.identity,"launchWebAuthFlow");
    await expect(loginInteractive()).rejects.toMatchObject({code:"AUTH_RECONNECT_REQUIRED"});
    expect(launch).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps a rotated refresh token when only the local cookie intent changes", async () => {
    await chrome.storage.local.set({"quicklogin.tokens":{accessToken:"expired",refreshToken:"old-refresh",expiresAt:0}});
    let release!: (response:Response)=>void;
    vi.mocked(fetch).mockImplementation((input)=>String(input).endsWith("/oauth2/token")
      ? new Promise((resolve)=>{release=resolve;}) : Promise.resolve(Response.json({ok:true})));
    const pending=authorizedFetch("/probe");
    const result=expect(pending).resolves.toMatchObject({status:200});
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledOnce());
    await updateLocalState((state)=>({...state,manualOverride:true,localGeneration:state.localGeneration+1}));
    release(Response.json({access_token:"new-access",refresh_token:"rotated-refresh",expires_in:300}));
    await result;
    expect((await chrome.storage.local.get("quicklogin.tokens"))["quicklogin.tokens"]).toMatchObject({refreshToken:"rotated-refresh"});
  });
  it("does not restore tokens from a refresh that finishes after disconnect", async () => {
    await chrome.storage.local.set({
      "quicklogin.tokens": { accessToken: "expired", refreshToken: "synthetic", expiresAt: 0 },
    });
    let release!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation((input) => String(input).endsWith("/oauth2/token")
      ? new Promise((resolve) => { release = resolve; })
      : Promise.resolve(Response.json({ ok: true })));
    const pending = authorizedFetch("/probe");
    const result = expect(pending).rejects.toMatchObject({ code: "AUTH_RECONNECT_REQUIRED" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await clearDeviceAuthorization();
    release(Response.json({ access_token: "late-access", refresh_token: "late-refresh", expires_in: 300 }));
    await result;
    expect((await chrome.storage.local.get("quicklogin.tokens"))["quicklogin.tokens"]).toBeFalsy();
  });
  it("rejects an OAuth callback with the right state but a different path", async () => {
    vi.spyOn(chrome.identity, "launchWebAuthFlow").mockImplementation(async ({ url }) =>
      `https://test-extension.chromiumapp.org/unexpected?code=synthetic&state=${new URL(url).searchParams.get("state")}`
    );
    vi.mocked(fetch).mockImplementation(async (input) => Response.json(
      String(input).endsWith("/oauth2/token")
        ? { access_token: "fresh-access", refresh_token: "fresh-refresh", expires_in: 300 }
        : response(deviceStatus)
    ));
    await expect(loginInteractive()).rejects.toThrow("OAUTH_STATE_MISMATCH");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([{ error: "invalid_grant" }, { code: "INVALID_GRANT", message: "invalid refresh token" }])("recognizes invalid refresh grants: %j", async (body) => {
    await chrome.storage.local.set({
      "quicklogin.tokens": { accessToken: "expired", refreshToken: "synthetic", expiresAt: 0 },
    });
    vi.mocked(fetch).mockResolvedValue(Response.json(body, { status: 400 }));
    await expect(authorizedFetch("/probe")).rejects.toMatchObject({ code: "AUTH_RECONNECT_REQUIRED" });
  });

  it("retains a refresh grant when the token service is unavailable", async () => {
    await chrome.storage.local.set({
      "quicklogin.tokens": { accessToken: "expired", refreshToken: "synthetic", expiresAt: 0 },
    });
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 503 }));
    await expect(authorizedFetch("/probe")).rejects.toMatchObject({ code: "TEMPORARY_UNAVAILABLE" });
    expect((await chrome.storage.local.get("quicklogin.tokens"))["quicklogin.tokens"])
      .toMatchObject({ refreshToken: "synthetic" });
  });
  it("rejects a callback with a different OAuth state", async () => {
    vi.spyOn(chrome.identity, "launchWebAuthFlow").mockImplementation(async () =>
      "https://test-extension.chromiumapp.org/?code=synthetic&state=wrong"
    );
    await expect(loginInteractive()).rejects.toThrow("OAUTH_STATE_MISMATCH");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses one refresh request for concurrent authorized requests", async () => {
    await chrome.storage.local.set({
      "quicklogin.tokens": {
        accessToken: "expired-access",
        refreshToken: "synthetic-refresh",
        expiresAt: 0,
      },
    });
    let refreshCalls = 0;
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/oauth2/token")) {
        refreshCalls += 1;
        return Response.json({
          access_token: "fresh-access",
          refresh_token: "fresh-refresh",
          expires_in: 300,
        });
      }
      return Response.json({ ok: true });
    });
    await Promise.all(Array.from({ length: 10 }, () => authorizedFetch("/probe")));
    expect(refreshCalls).toBe(1);
    const tokenCall = vi.mocked(fetch).mock.calls.find(([input]) =>
      String(input).endsWith("/oauth2/token")
    );
    expect(String(tokenCall?.[0])).toBe("https://auth.cqu.moe/api/v1/auth/oauth2/token");
    expect(new URLSearchParams(String(tokenCall?.[1]?.body)).get("resource"))
      .toBe(stableResource);
  });

  it("replays an API request only once after a 401", async () => {
    await chrome.storage.local.set({
      "quicklogin.tokens": {
        accessToken: "current-access",
        refreshToken: "synthetic-refresh",
        expiresAt: Date.now() + 300_000,
      },
    });
    let apiCalls = 0;
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input).endsWith("/oauth2/token")) {
        return Response.json({
          access_token: "fresh-access",
          refresh_token: "fresh-refresh",
          expires_in: 300,
        });
      }
      apiCalls += 1;
      return apiCalls === 1
        ? Response.json({ code: "AUTH_RECONNECT_REQUIRED", detail: "access token expired" }, { status: 401 })
        : Response.json({ ok: true });
    });
    expect((await authorizedFetch("/probe")).status).toBe(200);
    expect(apiCalls).toBe(2);
  });

  it.each([false, true])("recovers an offline refresh replay with an ended sid (revoked=%s)", async revoked => {
    await chrome.storage.local.set({ "quicklogin.tokens": {
      accessToken: "old-session-access", refreshToken: "old-refresh", expiresAt: Date.now() + 300_000,
    } });
    const refreshedWith: string[] = [];
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith("/oauth2/token")) {
        const refresh = new URLSearchParams(String(init?.body)).get("refresh_token")!;
        refreshedWith.push(refresh);
        if (refreshedWith.length === 2 && revoked) return Response.json({ error: "invalid_grant" }, { status: 400 });
        return Response.json({ access_token: refreshedWith.length === 1 ? "cached-session-access" : "offline-access",
          refresh_token: refreshedWith.length === 1 ? "rotated-refresh" : "offline-refresh", expires_in: 3600 });
      }
      return new Headers(init?.headers).get("authorization") === "Bearer offline-access"
        ? Response.json({ ok: true }) : Response.json({ code: "AUTH_RECONNECT_REQUIRED" }, { status: 401 });
    });
    if (revoked) await expect(authorizedFetch("/probe")).rejects.toMatchObject({ code: "AUTH_RECONNECT_REQUIRED" });
    else expect((await authorizedFetch("/probe")).status).toBe(200);
    expect(refreshedWith).toEqual(["old-refresh", "rotated-refresh"]);
  });

  it("bounds authentication retries and never refreshes a revoked device", async () => {
    await chrome.storage.local.set({ "quicklogin.tokens": {
      accessToken: "current-access", refreshToken: "refresh", expiresAt: Date.now() + 300_000,
    } });
    vi.mocked(fetch).mockImplementation(async input => String(input).endsWith("/oauth2/token")
      ? Response.json({ access_token: "still-rejected", refresh_token: "refresh", expires_in: 3600 })
      : Response.json({ code: "AUTH_RECONNECT_REQUIRED" }, { status: 401 }));
    expect((await authorizedFetch("/probe")).status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(5);
    vi.mocked(fetch).mockClear().mockResolvedValue(Response.json({ code: "DEVICE_REVOKED" }, { status: 401 }));
    expect((await authorizedFetch("/probe")).status).toBe(401);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("cannot restore authorization when disconnected during the second forced refresh", async () => {
    await chrome.storage.local.set({ "quicklogin.tokens": {
      accessToken: "old-access", refreshToken: "old-refresh", expiresAt: Date.now() + 300_000,
    } });
    let refreshes = 0;
    let release!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation(async input => {
      if (!String(input).endsWith("/oauth2/token")) return Response.json({ code: "AUTH_RECONNECT_REQUIRED" }, { status: 401 });
      if (++refreshes === 1) return Response.json({ access_token: "cached-access", refresh_token: "rotated-refresh", expires_in: 3600 });
      return new Promise(resolve => { release = resolve; });
    });
    const pending = authorizedFetch("/probe");
    const rejected = expect(pending).rejects.toMatchObject({ code: "AUTH_RECONNECT_REQUIRED" });
    await vi.waitFor(() => expect(refreshes).toBe(2));
    await clearDeviceAuthorization();
    release(Response.json({ access_token: "late-access", refresh_token: "late-refresh", expires_in: 3600 }));
    await rejected;
    expect((await chrome.storage.local.get("quicklogin.tokens"))["quicklogin.tokens"]).toBeFalsy();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("does not replay an old report under a replacement authorization after a delayed 401", async () => {
    const state = await readLocalState();
    await chrome.storage.local.set({ "quicklogin.tokens": {
      accessToken: "old-access", refreshToken: "old-refresh", expiresAt: Date.now() + 300_000,
    } });
    let release!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const request = authorizedFetch("/report", { method: "POST", body: "{}" });
    const rejected = expect(request).rejects.toMatchObject({ code: "OPERATION_CANCELLED" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await updateLocalStateWith({ "quicklogin.tokens": {
      accessToken: "new-access", refreshToken: "new-refresh", expiresAt: Date.now() + 300_000,
    } }, current => ({ ...current, authGeneration: state.authGeneration + 1 }));
    release(Response.json({ code: "AUTH_RECONNECT_REQUIRED" }, { status: 401 }));
    await rejected;
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not attach an old token read to a replacement authorization generation", async () => {
    await readLocalState();
    await chrome.storage.local.set({ "quicklogin.tokens": { accessToken: "old-access", refreshToken: "old-refresh", expiresAt: 0 } });
    const replacement = { accessToken: "replacement-access", refreshToken: "replacement-refresh", expiresAt: Date.now() + 300_000 };
    const get = chrome.storage.local.get.bind(chrome.storage.local);
    let replaced = false;
    vi.spyOn(chrome.storage.local, "get").mockImplementation(async keys => {
      const result = await get(keys);
      if (keys === "quicklogin.tokens" && !replaced) {
        replaced = true;
        await updateLocalStateWith({ "quicklogin.tokens": replacement }, state => ({ ...state, authGeneration: state.authGeneration + 1 }));
      }
      return result;
    });
    vi.mocked(fetch).mockResolvedValue(Response.json({ access_token: "stale-refresh-access", refresh_token: "stale-refresh-token", expires_in: 300 }));
    await expect(authorizedFetch("/probe")).rejects.toMatchObject({ code: "OPERATION_CANCELLED" });
    expect((await get("quicklogin.tokens"))["quicklogin.tokens"]).toEqual(replacement);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses v1 OAuth endpoints and the stable resource for an authorization-code grant", async () => {
    const launch = vi.spyOn(chrome.identity, "launchWebAuthFlow")
      .mockImplementation(async ({ url }) => {
        const authorize = new URL(url);
        return `${chrome.identity.getRedirectURL()}?code=synthetic&state=${authorize.searchParams.get("state")}`;
      });
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input).endsWith("/oauth2/token")) {
        return Response.json({
          access_token: "fresh-access",
          refresh_token: "fresh-refresh",
          expires_in: 300,
        });
      }
      return Response.json(response(deviceStatus));
    });

    await loginInteractive();

    const authorize = new URL(launch.mock.calls[0]![0].url);
    expect(authorize.origin + authorize.pathname)
      .toBe("https://auth.cqu.moe/api/v1/auth/oauth2/authorize");
    expect(authorize.searchParams.get("resource")).toBe(stableResource);
    const tokenCall = vi.mocked(fetch).mock.calls.find(([input]) =>
      String(input).endsWith("/oauth2/token")
    );
    expect(String(tokenCall?.[0])).toBe("https://auth.cqu.moe/api/v1/auth/oauth2/token");
    const tokenBody = new URLSearchParams(String(tokenCall?.[1]?.body));
    expect(tokenBody.get("grant_type")).toBe("authorization_code");
    expect(tokenBody.get("resource")).toBe(stableResource);
  });

  it("retries device registration with the saved grant before starting another OAuth flow", async () => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue("macOS");
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36"
    );
    await chrome.storage.local.set({
      "quicklogin.tokens": {
        accessToken: "saved-access",
        refreshToken: "saved-refresh",
        expiresAt: Date.now() + 300_000,
      },
    });
    const launch = vi.spyOn(chrome.identity, "launchWebAuthFlow");
    vi.mocked(fetch).mockResolvedValue(Response.json(response({
      centralUserId: "central-user-a",
      deviceId: "device-from-saved-grant",
      snapshot: { ...snapshot(), identity: { ...snapshot().identity, deviceId: "device-from-saved-grant" } },
    })));

    await loginInteractive();

    expect(launch).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(fetch).mock.calls[0]![0]))
      .toBe("https://auth.cqu.moe/api/v1/cqu/quicklogin/registrations");
    expect(vi.mocked(fetch).mock.calls[0]![1]?.method).toBe("POST");
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]![1]?.body))).toMatchObject({
      protocolVersion: 3, deviceName: "macOS Chrome",
      client: { extensionVersion: "0.2.0", browserVersion: "140.0.0.0" },
    });
    await expect(chrome.storage.local.get("quicklogin.state.v2")).resolves
      .toMatchObject({
        "quicklogin.state.v2": { deviceId: "device-from-saved-grant", centralUserId: "central-user-a" },
      });
  });
});
