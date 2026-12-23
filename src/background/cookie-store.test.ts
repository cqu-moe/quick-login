import { beforeEach, describe, expect, it, vi } from "vitest";
import { installChromeFake } from "../test/chrome-fake";
import { initialLocalState, readLocalState, updateLocalState } from "./storage";
import { applyEnvelope, clearOwnedCookies, recoverInterruptedWrite, verifyManagedCookies } from "./cookie-store";
import { JOURNAL_KEY, SNAPSHOT_KEY, snapshotId } from "./cookie-journal";
import type { CookieEnvelope } from "../shared/contracts";

let fake: ReturnType<typeof installChromeFake>;
const envelope: CookieEnvelope = {
  protocolVersion: 2,
  deviceId: "device-a",
  generation: 4,
  sessionVersion: 7,
  createdAt: 1_700_000_000_000,
  cookies: [
    {
      name: "SOURCEID_TGC", value: "synthetic-test-session",
      domain: "sso.cqu.edu.cn", path: "/", secure: true, httpOnly: true,
      sameSite: "Lax", expires: -1,
    },
    {
      name: "SESSION", value: "synthetic-persistent",
      domain: ".sso.cqu.edu.cn", path: "/login", secure: true, httpOnly: true,
      sameSite: "None", expires: 1_900_000_000,
    },
  ],
};

beforeEach(async () => {
  fake = installChromeFake();
  await chrome.storage.local.set({
    "quicklogin.state.v2": {
      ...initialLocalState(), deviceId: "device-a", localGeneration: 1,
      serverGeneration: 4, enabledIntent: true,
    },
  });
});

describe("managed SSO cookies", () => {
  it("removes shadowing domain and path copies without touching unrelated cookies", async () => {
    for (const [name, path, domain] of [
      ["SOURCEID_TGC", "/", ".sso.cqu.edu.cn"], ["SOURCEID_TGC", "/login", undefined],
      ["SESSION", "/", undefined], ["unrelated", "/", undefined],
    ]) {
      await chrome.cookies.set({ url: "https://sso.cqu.edu.cn/login", name, path, domain, value: "previous" });
    }
    await applyEnvelope(envelope, { localGeneration: 1 });
    expect(fake.cookieStore.size).toBe(3);
    expect(fake.getCookie("unrelated")?.value).toBe("previous");
    expect(await verifyManagedCookies((await readLocalState()).managed)).toBe(true);
  });
  it("checks the exact write when Chrome returns a shadowing cookie instead", async () => {
    const set = chrome.cookies.set.bind(chrome.cookies);
    const shadow = await set({ url: "https://sso.cqu.edu.cn/", domain: ".sso.cqu.edu.cn",
      name: "SOURCEID_TGC", value: "shadow", path: "/", secure: true });
    vi.spyOn(chrome.cookies, "set").mockImplementation(async details => {
      const written = await set(details);
      return details.name === "SOURCEID_TGC" && !details.domain ? shadow : written;
    });
    await expect(applyEnvelope(envelope, { localGeneration: 1 })).resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("synthetic-test-session");
  });
  it("rolls back the exact interrupted write without waiting for a domain cookie to disappear",async()=>{
    await chrome.cookies.set({url:"https://sso.cqu.edu.cn/",domain:".sso.cqu.edu.cn",name:"SOURCEID_TGC",
      value:"foreign-domain-cookie",path:"/",storeId:"0",secure:true});
    const original=chrome.cookies.set.bind(chrome.cookies);
    vi.spyOn(chrome.cookies,"set").mockImplementationOnce(async details => {
      await original(details); throw new Error("write response interrupted");
    });
    await expect(applyEnvelope(envelope,{localGeneration:1})).rejects.toMatchObject({ code: "COOKIE_WRITE_TRANSIENT" });
    expect([...fake.cookieStore.values()].map(cookie => cookie.value)).toEqual(["foreign-domain-cookie"]);
    expect((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]).toBeUndefined();
  });
  it("keeps the journal if the browser cannot remove the interrupted write", async () => {
    const set = chrome.cookies.set.bind(chrome.cookies);
    vi.spyOn(chrome.cookies, "set").mockImplementationOnce(async details => {
      await set(details);
      throw new Error("write response interrupted");
    }).mockImplementationOnce(async () => null);
    await expect(applyEnvelope(envelope, { localGeneration: 1 })).rejects.toMatchObject({ code: "COOKIE_WRITE_TRANSIENT" });
    expect((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]).toMatchObject({ phase: "writing" });
    await recoverInterruptedWrite();
    expect(fake.getCookie("SOURCEID_TGC")).toBeNull();
    expect((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]).toBeUndefined();
  });
  it("restores a prepared cookie when the write succeeds but its response is interrupted", async () => {
    await chrome.cookies.set({
      url: "https://sso.cqu.edu.cn/", name: "SOURCEID_TGC", value: "previous-test-value",
      path: "/", storeId: "0", secure: true, httpOnly: true, sameSite: "lax",
    });
    const original = chrome.cookies.set.bind(chrome.cookies);
    let interrupted = false;
    vi.spyOn(chrome.cookies, "set").mockImplementation(async (details) => {
      const value = await original(details);
      if (!interrupted) { interrupted = true; throw new Error("response interrupted after browser write"); }
      return value;
    });
    await expect(applyEnvelope(envelope, { localGeneration: 1 }))
      .rejects.toMatchObject({ message: "COOKIE_WRITE_TRANSIENT", code: "COOKIE_WRITE_TRANSIENT", retryAfterMs: null });
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("previous-test-value");
  });

  it("preserves the permission error shape through the public apply seam", async () => {
    vi.spyOn(chrome.cookies, "set").mockImplementation(async () => null);

    await expect(applyEnvelope(envelope, { localGeneration: 1 }))
      .rejects.toMatchObject({ message: "COOKIE_PERMISSION_DENIED", code: "COOKIE_PERMISSION_DENIED", retryAfterMs: null });
  });

  it("discards an interrupted write after disable instead of restoring its snapshot", async () => {
    await applyEnvelope(envelope, { localGeneration: 1 });
    const managed = (await readLocalState()).managed.find((cookie) => cookie.name === "SOURCEID_TGC");
    expect(managed).toBeDefined();
    const current = fake.getCookie("SOURCEID_TGC")!;
    const entry = {
      name: current.name,
      domain: current.domain,
      path: current.path,
      storeId: current.storeId,
      digest: managed!.digest,
      previousDigest: "different-previous-digest",
      expectedDigest: managed!.digest,
      completed: true,
    };
    await chrome.storage.local.set({
      [JOURNAL_KEY]: {
        id: "journal-disable-fence", localGeneration: 1, serverGeneration: 4,
        sessionVersion: 7, phase: "writing", entries: [entry],
      },
    });
    await chrome.storage.session.set({
      [SNAPSHOT_KEY]: { [snapshotId(entry)]: { ...current, value: "previous-test-value" } },
    });
    await updateLocalState((state) => ({
      ...state, enabledIntent: false, localGeneration: state.localGeneration + 1,
    }));

    await recoverInterruptedWrite();

    expect(fake.getCookie("SOURCEID_TGC")).toBeNull();
    expect((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]).toBeUndefined();
    expect(await readLocalState()).toMatchObject({ localWriteState: "idle" });
  });

  it("leaves a different domain cookie that appeared before disable alone", async () => {
    await applyEnvelope(envelope, { localGeneration: 1 });
    await chrome.cookies.set({ url:"https://sso.cqu.edu.cn/", domain:".sso.cqu.edu.cn", name:"SOURCEID_TGC",
      value:"foreign-domain-cookie", path:"/", storeId:"0", secure:true });
    await clearOwnedCookies();
    const cookies = await chrome.cookies.getAll({ name: "SOURCEID_TGC", storeId: "0" });
    expect(cookies.map(cookie => cookie.value)).toEqual(["foreign-domain-cookie"]);
  });
  it("applies host-only and domain cookies and only clears owned values", async () => {
    await expect(applyEnvelope(envelope, { localGeneration: 1 }))
      .resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.hostOnly).toBe(true);
    expect(fake.getCookie("SESSION", "/login")?.domain).toBe(".sso.cqu.edu.cn");
    expect(await verifyManagedCookies((await readLocalState()).managed)).toBe(true);

    await chrome.cookies.set({
      url: "https://sso.cqu.edu.cn/", name: "SOURCEID_TGC", value: "foreign",
      path: "/", storeId: "0", secure: true,
    });
    await clearOwnedCookies();
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("foreign");
    expect(fake.getCookie("SESSION", "/login")).toBeNull();
  });

  it("rolls back completed entries when a later write fails", async () => {
    await chrome.cookies.set({
      url: "https://sso.cqu.edu.cn/", name: "SOURCEID_TGC", value: "previous-test-value",
      path: "/", storeId: "0", secure: true, httpOnly: true, sameSite: "lax",
    });
    const original = chrome.cookies.set.bind(chrome.cookies);
    let calls = 0;
    vi.spyOn(chrome.cookies, "set").mockImplementation(async (details) => {
      calls += 1;
      if (calls === 2) throw new Error("temporary");
      return original(details);
    });
    await expect(applyEnvelope(envelope, { localGeneration: 1 }))
      .rejects.toMatchObject({ code: "COOKIE_WRITE_TRANSIENT" });
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("previous-test-value");
  });

  it("overwrites an unowned TGC without additional consent", async () => {
    await chrome.cookies.set({
      url: "https://sso.cqu.edu.cn/", name: "SOURCEID_TGC", value: "foreign",
      path: "/", storeId: "0", secure: true,
    });
    await expect(applyEnvelope(envelope, { localGeneration: 1 }))
      .resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("synthetic-test-session");
  });

  it("finds a host-only cookie without relying on Chrome's domain query filter", async () => {
    const getAll = chrome.cookies.getAll.bind(chrome.cookies);
    vi.spyOn(chrome.cookies, "getAll").mockImplementation(async (details) => {
      if (details.domain) return [];
      return getAll(details);
    });

    await expect(applyEnvelope(envelope, {
      localGeneration: 1,
    })).resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("synthetic-test-session");
  });

  it("reads host-only cookies through the exact SSO URL", async () => {
    const getAll = chrome.cookies.getAll.bind(chrome.cookies);
    vi.spyOn(chrome.cookies, "getAll").mockImplementation(async (details) => {
      const cookies = await getAll(details);
      if (details.name && !details.url) {
        return cookies.filter((cookie) => !cookie.hostOnly);
      }
      return cookies;
    });

    await expect(applyEnvelope(envelope, {
      localGeneration: 1,
    })).resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("synthetic-test-session");
  });

  it("falls back to single-cookie lookup when Chrome omits a host-only cookie from getAll", async () => {
    const getAll = chrome.cookies.getAll.bind(chrome.cookies);
    vi.spyOn(chrome.cookies, "getAll").mockImplementation(async (details) =>
      (await getAll(details)).filter((cookie) => !cookie.hostOnly)
    );

    await expect(applyEnvelope(envelope, {
      localGeneration: 1,
    })).resolves.toBe("applied");
    expect(fake.getCookie("SOURCEID_TGC")?.value).toBe("synthetic-test-session");
    expect(await verifyManagedCookies((await readLocalState()).managed)).toBe(true);
  });

  it("accepts Chrome-normalized attributes after verifying the returned cookie", async () => {
    const originalSet = chrome.cookies.set.bind(chrome.cookies);
    vi.spyOn(chrome.cookies, "set").mockImplementation((details) =>
      originalSet({
        ...details,
        expirationDate: details.expirationDate === undefined
          ? undefined
          : Math.floor(details.expirationDate),
      })
    );
    const normalized = {
      ...envelope,
      cookies: envelope.cookies.map((cookie) =>
        cookie.name === "SESSION" ? { ...cookie, expires: 1_900_000_000.75 } : cookie
      ),
    };

    await expect(applyEnvelope(normalized, {
      localGeneration: 1,
    })).resolves.toBe("applied");
  });
});
