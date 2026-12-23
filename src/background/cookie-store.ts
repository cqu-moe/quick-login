import { SCHOOL_SSO_HOST, SCHOOL_SSO_ORIGIN } from "../shared/school-login";
import type { CookieEnvelope, ExportedCookie, LocalState, ManagedCookie } from "../shared/contracts";
import { validateCookieEnvelope } from "../shared/cookie-validation";
import { readLocalState, updateLocalState, updateLocalStateWith } from "./storage";
import { parseExportEnvelope, sameTuple, tupleForSnapshot, type ExportEnvelope } from "../shared/protocol-v3.generated";
import {
  clearJournal,
  JOURNAL_KEY,
  SNAPSHOT_KEY,
  snapshotId,
  writeJournal,
  type CookieJournal,
  type CookieSnapshots,
} from "./cookie-journal";

class SyncError extends Error {
  constructor(
    public readonly code: "COOKIE_WRITE_TRANSIENT" | "COOKIE_PERMISSION_DENIED",
    public readonly retryAfterMs: number | null = null
  ) {
    super(code);
  }
}

async function digestCookie(cookie: Pick<chrome.cookies.Cookie,
  "name" | "value" | "domain" | "path" | "secure" | "httpOnly" | "sameSite" | "session" | "expirationDate">): Promise<string> {
  const encoded = new TextEncoder().encode(JSON.stringify({
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    session: cookie.session,
    expirationDate: cookie.expirationDate ?? null,
  }));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cookieUrl(path: string): string {
  return `${SCHOOL_SSO_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
}

async function normalStoreId(): Promise<string> {
  const stores = await chrome.cookies.getAllCookieStores();
  if (stores.length !== 1) throw new SyncError("COOKIE_PERMISSION_DENIED");
  return stores[0].id;
}

async function getExact(entry: Pick<ManagedCookie, "name" | "domain" | "path" | "storeId">) {
  const candidates = await chrome.cookies.getAll({
    url: cookieUrl(entry.path),
    name: entry.name,
    storeId: entry.storeId,
  });
  const exact = candidates.find((cookie) =>
    !cookie.partitionKey && cookie.name === entry.name && cookie.domain === entry.domain &&
    cookie.path === entry.path && cookie.storeId === entry.storeId
  ) ?? null;
  if (exact) return exact;
  const single = await chrome.cookies.get({
    url: cookieUrl(entry.path),
    name: entry.name,
    storeId: entry.storeId,
  });
  return single && !single.partitionKey && single.name === entry.name && single.domain === entry.domain &&
    single.path === entry.path && single.storeId === entry.storeId
    ? single
    : null;
}

function setDetails(cookie: ExportedCookie, storeId: string): chrome.cookies.SetDetails {
  return {
    url: cookieUrl(cookie.path),
    name: cookie.name,
    value: cookie.value,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite === "Strict" ? "strict" :
      cookie.sameSite === "Lax" ? "lax" : "no_restriction",
    storeId,
    ...(cookie.domain.startsWith(".") ? { domain: cookie.domain } : {}),
    ...(cookie.expires !== -1 ? { expirationDate: cookie.expires } : {}),
  };
}

function returnedCookieMatches(
  written: chrome.cookies.Cookie,
  source: ExportedCookie,
  storeId: string
): boolean {
  const sameSite = source.sameSite === "Strict" ? "strict" :
    source.sameSite === "Lax" ? "lax" : "no_restriction";
  const expectedSession = source.expires === -1;
  return written.name === source.name && written.value === source.value &&
    written.domain === source.domain && written.path === source.path &&
    written.storeId === storeId && written.secure === source.secure &&
    written.httpOnly === source.httpOnly && written.sameSite === sameSite &&
    written.session === expectedSession &&
    (expectedSession ||
      (typeof written.expirationDate === "number" &&
       Math.abs(written.expirationDate - source.expires) < 1));
}

async function restore(cookie: chrome.cookies.Cookie): Promise<void> {
  const restored = await chrome.cookies.set({
    url: cookieUrl(cookie.path),
    name: cookie.name,
    value: cookie.value,
    domain: cookie.hostOnly ? undefined : cookie.domain,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    storeId: cookie.storeId,
    expirationDate: cookie.session ? undefined : cookie.expirationDate,
  });
  if (!restored) throw new SyncError("COOKIE_PERMISSION_DENIED");
}

type RollbackResult = "restored" | "discarded" | "incomplete";

async function rollback(journal: CookieJournal, snapshots: CookieSnapshots | null): Promise<RollbackResult> {
  let complete = true;
  let discarded = false;
  for (const entry of [...journal.entries].reverse()) {
    const state = await readLocalState();
    const rollbackAuthorized = state.enabledIntent && state.localGeneration === journal.localGeneration;
    const current = await getExact(entry);
    const currentDigest = current ? await digestCookie(current) : null;
    if (!rollbackAuthorized) {
      discarded = true;
      // A disable/revoke can commit while applyEnvelope holds the write lock. Remove
      // only the exact value this journal wrote; clearOwnedCookies runs afterward.
      if (current && currentDigest === entry.expectedDigest && !await expireExact(current)) complete = false;
      continue;
    }
    if (!current || currentDigest !== entry.expectedDigest) continue;
    if (entry.previousDigest === entry.expectedDigest) continue;
    const previous = snapshots?.[snapshotId(entry)];
    if (previous == null) { if (!await expireExact(current)) complete = false; }
    else await restore(previous);
  }
  return complete ? discarded ? "discarded" : "restored" : "incomplete";
}

// A longer path or a domain cookie can shadow a host-only cookie with the same name.
// Only the names in the current SSO export belong to this replacement.
async function shadowCookies(managed: ManagedCookie[]): Promise<chrome.cookies.Cookie[]> {
  const names = new Set(managed.map(entry => entry.name));
  const targets = new Set(managed.map(snapshotId));
  const cookies = await chrome.cookies.getAll({ domain: SCHOOL_SSO_HOST, storeId: managed[0].storeId });
  return cookies.filter(cookie => !cookie.partitionKey && names.has(cookie.name) &&
    (cookie.domain === SCHOOL_SSO_HOST || cookie.domain === `.${SCHOOL_SSO_HOST}`) &&
    !targets.has(snapshotId(cookie)));
}

async function expireExact(cookie: chrome.cookies.Cookie): Promise<boolean> {
  // cookies.remove selects by URL, so it can remove the new value instead.
  await chrome.cookies.set({
    url: cookieUrl(cookie.path), name: cookie.name, path: cookie.path,
    ...(cookie.hostOnly ? {} : { domain: cookie.domain }),
    secure: cookie.secure, httpOnly: cookie.httpOnly, storeId: cookie.storeId,
    value: "", expirationDate: 0,
  });
  return await getExact(cookie) === null;
}

async function applyEnvelopeUnlocked(
  raw: CookieEnvelope | ExportEnvelope,
  options: { localGeneration: number }
): Promise<"applied" | "cancelled"> {
  const envelope = raw.protocolVersion === 3 ? parseExportEnvelope(raw) : validateCookieEnvelope(raw);
  if ((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]) {
    await recoverJournal();
    if ((await chrome.storage.local.get(JOURNAL_KEY))[JOURNAL_KEY]) throw new SyncError("COOKIE_WRITE_TRANSIENT");
  }
  const state = await readLocalState();
  const canWrite = (current: LocalState) =>
    current.deviceId === envelope.deviceId && current.localGeneration === options.localGeneration &&
    current.serverGeneration === envelope.generation && current.enabledIntent &&
    (envelope.protocolVersion !== 3 || (envelope.applyBefore > Date.now() &&
      current.authorization === "authorized" && current.snapshot?.authorization.policy === "enabled" &&
      current.snapshot.observation === "fresh" && current.snapshot.freshUntil > Date.now() &&
      sameTuple(envelope, tupleForSnapshot(current.snapshot))));
  if (!canWrite(state)) return "cancelled";
  async function checkWrite() {
    if (!canWrite(await readLocalState())) throw new SyncError("COOKIE_WRITE_TRANSIENT");
  }

  const storeId = await normalStoreId();
  const journal: CookieJournal = {
    id: crypto.randomUUID(),
    localGeneration: options.localGeneration,
    serverGeneration: envelope.generation,
    sessionVersion: envelope.sessionVersion,
    phase: "writing",
    entries: [],
  };
  const snapshots: CookieSnapshots = {};
  await writeJournal(journal, snapshots);

  try {
    for (const cookie of envelope.cookies) {
      const identity = { name: cookie.name, domain: cookie.domain, path: cookie.path, storeId };
      const previous = await getExact(identity);
      const target = setDetails(cookie, storeId);
      const targetCookie = {
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain,
        path: cookie.path,
        secure: cookie.secure,
        httpOnly: cookie.httpOnly,
        sameSite: target.sameSite ?? "unspecified",
        session: cookie.expires === -1,
        expirationDate: target.expirationDate,
      };
      const digest = await digestCookie(targetCookie);
      const entry = {
        ...identity, digest,
        previousDigest: previous ? await digestCookie(previous) : null,
        expectedDigest: digest,
        completed: false,
      };
      journal.entries.push(entry);
      snapshots[snapshotId(entry)] = previous;
      await writeJournal(journal, snapshots);

      await checkWrite();
      let written: chrome.cookies.Cookie | null;
      try {
        written = await chrome.cookies.set(target);
      } catch {
        throw new SyncError("COOKIE_WRITE_TRANSIENT");
      }
      if (!written) throw new SyncError("COOKIE_PERMISSION_DENIED");
      // Chrome can return the first same-name cookie for the URL even
      // when it wrote the requested host-only value successfully.
      if (!returnedCookieMatches(written, cookie, storeId)) {
        written = await getExact(identity);
        if (!written || !returnedCookieMatches(written, cookie, storeId)) throw new SyncError("COOKIE_WRITE_TRANSIENT");
      }
      const writtenDigest = await digestCookie(written);
      entry.digest = writtenDigest;
      entry.expectedDigest = writtenDigest;
      entry.completed = true;
      await writeJournal(journal, snapshots);
      await checkWrite();
    }

    const managed: ManagedCookie[] = [];
    for (const entry of journal.entries) {
      const current = await getExact(entry);
      if (!current || await digestCookie(current) !== entry.expectedDigest) {
        throw new SyncError("COOKIE_WRITE_TRANSIENT");
      }
      managed.push({
        name: entry.name, domain: entry.domain, path: entry.path,
        storeId: entry.storeId, digest: entry.expectedDigest,
      });
    }
    for (const extra of await shadowCookies(managed)) {
      await checkWrite();
      if (!await expireExact(extra)) throw new SyncError("COOKIE_WRITE_TRANSIENT");
    }
    const keep = new Set(managed.map(snapshotId));
    for (const old of state.managed) {
      if (keep.has(snapshotId(old))) continue;
      const current = await getExact(old);
      if (current && await digestCookie(current) === old.digest) {
        await checkWrite();
        if (!await expireExact(current)) throw new SyncError("COOKIE_WRITE_TRANSIENT");
      }
    }

    journal.phase = "committed";
    await updateLocalStateWith({ [JOURNAL_KEY]: journal }, (current) => {
      if (!canWrite(current)) throw new SyncError("COOKIE_WRITE_TRANSIENT");
      return { ...current, managed, appliedVersion: envelope.sessionVersion, localWriteState: "ready", localError: null };
    });
    await clearJournal();
    return "applied";
  } catch (error) {
    const rollbackResult = await rollback(journal, snapshots);
    if (rollbackResult !== "incomplete") await clearJournal();
    else { journal.phase="writing"; await writeJournal(journal,snapshots); }
    throw error;
  }
}

export async function matchesCookie(entry: ManagedCookie): Promise<boolean> {
  const current = await getExact(entry);
  return !!current && await digestCookie(current) === entry.digest;
}

export async function verifyManagedCookies(managed: ManagedCookie[]): Promise<boolean> {
  if (!managed.some(entry => entry.name === "SOURCEID_TGC")) return false;
  if ((await shadowCookies(managed)).length) return false;
  for (const entry of managed) {
    if (!await matchesCookie(entry)) return false;
  }
  return true;
}

async function clearOwnedCookiesUnlocked(): Promise<void> {
  const state = await readLocalState();
  const remaining: ManagedCookie[] = [];
  for (const entry of state.managed) {
    const current = await getExact(entry);
    if (current && await digestCookie(current) === entry.digest && !await expireExact(current)) {
      remaining.push(entry);
    }
  }
  await updateLocalState((current) => ({
    ...current,
    managed: remaining,
    appliedVersion: null,
  }));
}

async function recoverJournal(): Promise<void> {
  const stored = await chrome.storage.local.get(JOURNAL_KEY);
  const journal = stored[JOURNAL_KEY] as CookieJournal | undefined;
  if (!journal) return;
  if (journal.phase === "committed") {
    await clearJournal();
    return;
  }
  const session = await chrome.storage.session.get(SNAPSHOT_KEY);
  const snapshots = (session[SNAPSHOT_KEY] as CookieSnapshots | undefined) ?? null;
  const result=await rollback(journal,snapshots);
  if (result !== "incomplete") await clearJournal();
  if (result === "restored") {
    await updateLocalState((state) => ({ ...state, localWriteState:"error",
      localError:"LOCAL_WRITE_FAILED",receipt:null,pendingAck:false }));
  } else if (result === "discarded") {
    await updateLocalState((state) => ({ ...state, localWriteState:"idle",
      receipt:null,pendingAck:false }));
  } else {
    await updateLocalState((state) => ({ ...state, localWriteState:"error",
      localError:"LOCAL_COOKIE_CONFLICT",receipt:null,pendingAck:false }));
  }
}

let cookieWriteQueue: Promise<unknown> = Promise.resolve();

function serializeCookieWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = cookieWriteQueue.then(operation);
  cookieWriteQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function applyEnvelope(
  raw: CookieEnvelope | ExportEnvelope,
  options: { localGeneration: number }
): Promise<"applied" | "cancelled"> {
  return serializeCookieWrite(() => applyEnvelopeUnlocked(raw, options));
}

export function clearOwnedCookies(): Promise<void> {
  return serializeCookieWrite(clearOwnedCookiesUnlocked);
}

export function recoverInterruptedWrite(): Promise<void> {
  return serializeCookieWrite(recoverJournal);
}
