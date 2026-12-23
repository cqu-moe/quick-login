import type { LocalState } from "../shared/contracts";
import { PREPARING_SYNC_DELAY_MS, SYNC_ALARM } from "../shared/config";
import { PROTOCOL_VERSION, REASON_CODES, sameTuple, tupleForSnapshot, type DeviceSnapshot, type ExportEnvelope, type Receipt, type ReasonCode } from "../shared/protocol-v3.generated";
import * as api from "./api-v3";
import { clearDeviceAuthorization } from "./auth";
import { readLocalState, updateLocalState } from "./storage";
import { applyEnvelope, clearOwnedCookies, matchesCookie, verifyManagedCookies } from "./cookie-store";
import { withUpdateGuard } from "./updates";
import {
  captureQuickloginOperation,
  durationFrom,
  telemetryTrigger,
  telemetryErrorCode,
} from "./posthog";

export type SyncReason = "alarm" | "startup" | "network" | "enable" | "login_form" | "user_retry" | "popup";
type SyncRunResult = {
  outcome: "success" | "failure" | "partial" | "canceled";
  noOp?: boolean;
  suppressSyncEvent?: boolean;
};
let syncFlight: Promise<void> | null = null;
const pendingReasons = new Set<SyncReason>();

async function schedule(when: number): Promise<void> {
  await chrome.alarms.create(`${SYNC_ALARM}-retry`, { when: Math.max(Date.now() + 30_000, when) });
}

export async function recordFailure(error: unknown): Promise<void> {
  const candidate = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  const code: ReasonCode = (REASON_CODES as readonly string[]).includes(candidate)
    ? candidate as ReasonCode : candidate === "COOKIE_PERMISSION_DENIED" ? "LOCAL_PERMISSION_DENIED" :
      candidate === "COOKIE_WRITE_TRANSIENT" ? "LOCAL_WRITE_FAILED" : "INTERNAL_STATE_UNAVAILABLE";
  if (code === "DEVICE_REVOKED") {
    await updateLocalState((state) => ({ ...state, localGeneration:state.localGeneration+1,
      authorization:"revoked", enabledIntent:false, centralUserId:null, receipt:null, pendingAck:false, localError:code }));
    await clearOwnedCookies();
    await clearDeviceAuthorization();
    await updateLocalState((state) => ({ ...state, authorization:"revoked", localError:code }));
    return;
  }
  const state = await updateLocalState((current) => {
    const failures = current.networkFailures + 1;
    const delays = [30_000,60_000,180_000,300_000];
    const retryAt = code === "AUTH_RECONNECT_REQUIRED" ? null : error instanceof api.ApiFailure && error.retryAt !== null ? error.retryAt :
      Date.now() + Math.round(delays[Math.min(failures-1,delays.length-1)] * (0.8+Math.random()*0.4));
    return { ...current, localError:code, networkFailures:failures, nextAttemptAt:retryAt,
      observation: code.startsWith("LOCAL_") ? current.observation : "unreachable",
      localWriteState: code.startsWith("LOCAL_") ? "error" : current.localWriteState,
      authorization: code === "AUTH_RECONNECT_REQUIRED" ? "reconnect_required" : current.authorization,
      protocolSupport: code === "PROTOCOL_UNSUPPORTED" || code === "CLIENT_UPDATE_REQUIRED" ? "client_update_required" : current.protocolSupport };
  });
  if (state.nextAttemptAt === null) await chrome.alarms.clear(`${SYNC_ALARM}-retry`);
  else await schedule(state.nextAttemptAt);
}

async function adopt(snapshot: DeviceSnapshot, fence: number, centralUserId?: string): Promise<LocalState> {
  return updateLocalState((current) => {
    if (current.localGeneration !== fence || current.deviceId !== snapshot.identity.deviceId) return current;
    const old = current.snapshot;
    if (old && snapshot.versions.generation < old.versions.generation) return current;
    if (old && snapshot.versions.generation === old.versions.generation &&
        (snapshot.versions.deviceRevision < old.versions.deviceRevision ||
         snapshot.versions.accountRevision < old.versions.accountRevision ||
         (snapshot.versions.bindingRevision !== null && old.versions.bindingRevision !== null &&
          snapshot.versions.bindingRevision < old.versions.bindingRevision))) return current;
    const tuple = tupleForSnapshot(snapshot);
    const invalidated = current.serverGeneration !== snapshot.versions.generation ||
      (old !== null && !sameTuple(tupleForSnapshot(old), tuple));
    const validReceipt = tuple !== null && sameTuple(current.receipt, tuple);
    return { ...current, ...(centralUserId !== undefined ? { centralUserId } : {}), snapshot, serverGeneration:snapshot.versions.generation,
      localGeneration: current.localGeneration + (invalidated ? 1 : 0),
      authorization:snapshot.authorization.state, observation:snapshot.observation,
      lastConfirmedAt:Date.now(), networkFailures:0, nextAttemptAt:null, localError:null,
      receipt:validReceipt ? current.receipt : null, pendingAck:validReceipt && current.pendingAck,
      appliedVersion:validReceipt ? current.appliedVersion : null,
      localWriteState: invalidated && current.localWriteState === "ready" ? "idle" : current.localWriteState };
  });
}

// Both ACK transports finish the same local transition after their own freshness checks.
function acknowledgedState(state: LocalState, receipt: Receipt | null): LocalState {
  if (!receipt) {
    return { ...state, receipt: null, pendingAck: false, appliedVersion: null, localWriteState: "idle" };
  }
  const recovered = receipt.result === "applied" && receipt.verifiedAt !== null &&
    state.loginRecovery?.appliedExportId === receipt.exportId;
  return {
    ...state,
    pendingAck: false,
    loginRecovery: recovered && state.loginRecovery
      ? { ...state.loginRecovery, acknowledgedExportId: receipt.exportId }
      : state.loginRecovery,
  };
}

async function ackCurrent(local: LocalState): Promise<void> {
  if (!local.receipt) return;
  const receipt = local.receipt;
  const ack = await api.acknowledge(receipt);
  const after = await readLocalState();
  if (after.localGeneration !== local.localGeneration || !sameTuple(after.receipt,receipt)) return;
  if (ack.exportId !== receipt.exportId || ack.reportEpoch !== after.reportEpoch || ack.clientReportSeq !== after.clientReportSeq) {
    throw new api.ApiFailure("CONTRACT_INVALID");
  }
  if (!ack.accepted || !sameTuple(ack.acceptedTuple,receipt)) {
    await updateLocalState(state => acknowledgedState(state, null));
    await schedule(Date.now()+30_000);
    return;
  }
  await adopt(ack.snapshot, local.localGeneration);
  await updateLocalState((state) => state.localGeneration === local.localGeneration &&
    state.receipt?.exportId === receipt.exportId && sameTuple(state.receipt,receipt)
    ? acknowledgedState(state, receipt) : state);
}

async function runSyncInner(reason: SyncReason): Promise<SyncRunResult> {
  let local = await readLocalState();
  if (!local.deviceId || local.authorization === "authorizing" || local.authorization === "revoked" || local.authorization === "reconnect_required") {
    return { outcome: "success", noOp: true };
  }
  if (reason === "alarm" && local.nextAttemptAt !== null && Date.now() < local.nextAttemptAt) {
    return { outcome: "success", noOp: true };
  }
  const fence = local.localGeneration;
  let activeApply: { envelope: ExportEnvelope; startedAt: number } | null = null;
  try {
    if (reason === "startup" || local.protocolSupport !== "supported" || !local.snapshot) {
      const capabilities = await api.capabilities();
      if (!capabilities.supportedProtocolVersions.includes(PROTOCOL_VERSION) || !capabilities.features.reconcile || !capabilities.features.receipts) {
        await updateLocalState((state) => ({ ...state,protocolSupport:"service_upgrading",observation:"stale" }));
        await schedule(Date.now()+60_000);
        return { outcome: "partial" };
      }
      await updateLocalState((state) => ({ ...state,protocolSupport:"supported" }));
    }
    if (local.receipt) {
      const intact = await verifyManagedCookies(local.managed);
      const ticket = local.managed.find(entry => entry.name === "SOURCEID_TGC");
      const ticketIntact = intact || (ticket && await matchesCookie(ticket));
      local = await updateLocalState(state => {
        if (state.localGeneration !== fence || !state.receipt) return state;
        if (intact) return { ...state, receipt: { ...state.receipt, verifiedAt: Date.now() } };
        // Allow one restore of a missing/changed local copy. Once the school
        // rejects that restore, losing the cookie must not reset the retry.
        const round = state.loginRecovery;
        const restore = !ticketIntact && round?.stage === "restoring" && !round.appliedExportId;
        return { ...state, receipt: null, pendingAck: false, appliedVersion: null, localWriteState: "idle",
          loginRecovery: restore ? { ...round, rejectedTuple: null } : round };
      });
    }
    const result = await api.reconcile();
    if ((await readLocalState()).localGeneration !== fence) return { outcome: "canceled" };
    local = await adopt(result.snapshot,fence,result.centralUserId);
    if (local.snapshot !== null && local.snapshot.snapshotId !== result.snapshot.snapshotId) {
      return { outcome: "canceled" };
    }
    const ack = result.receiptAck;
    if (ack && local.receipt && ack.exportId === local.receipt.exportId &&
        ack.reportEpoch === local.reportEpoch && ack.clientReportSeq === local.clientReportSeq) {
      if (ack.accepted && !sameTuple(ack.acceptedTuple,local.receipt)) throw new api.ApiFailure("CONTRACT_INVALID");
      local = await updateLocalState((state) => {
        if (state.localGeneration !== local.localGeneration || state.receipt?.exportId !== ack.exportId) return state;
        return acknowledgedState(state, ack.accepted ? state.receipt : null);
      });
    }
    let remote = local.snapshot;
    if (!remote) return { outcome: "success", noOp: true };
    if (local.pendingCommand) {
      const command = local.pendingCommand;
      // A known policy block needs user action, not a doomed enable request.
      if (!command.enabled || !["master_off","quota_blocked"].includes(remote.authorization.policy)) {
        const update = await api.operate("set_enabled",remote,command.id,command.enabled);
        local = await adopt(update.snapshot,local.localGeneration);
      }
      local = await updateLocalState((state) => state.pendingCommand?.id === command.id
        ? { ...state,pendingCommand:null,pendingOperation:null } : state);
      remote = local.snapshot!;
    }
    if (remote.authorization.state === "revoked") throw new api.ApiFailure("DEVICE_REVOKED");
    if (remote.authorization.policy !== "enabled" || !local.enabledIntent) {
      await clearOwnedCookies();
      await updateLocalState((state) => ({ ...state,receipt:null,pendingAck:false,localWriteState:"idle" }));
      return { outcome: "success", noOp: true };
    }
    if (local.authorization !== "authorized" || remote.observation !== "fresh" || remote.freshUntil <= Date.now()) {
      return { outcome: "success", noOp: true };
    }
    const rejected = local.schoolAccess === "login_form_seen";
    const rejectedTuple = rejected && local.loginRecovery && !local.loginRecovery.failed ? local.loginRecovery.rejectedTuple : null;
    // Auth can still report ready between the export deadline and its next alarm.
    const expired = remote.cloud.state === "ready" && !remote.capabilities.canExport &&
      (remote.cloud.usableUntil === null || remote.cloud.usableUntil <= Date.now());
    const needsLogin = expired || sameTuple(rejectedTuple, tupleForSnapshot(remote)) ||
      (reason === "user_retry" && (remote.cloud.state !== "ready" || rejected));
    const waiting = remote.cloud.retryAt !== null && Date.now() < remote.cloud.retryAt;
    const preparing = ["logging_in", "refreshing", "queued"].includes(remote.cloud.state) && !!remote.cloud.operationId;
    if ((needsLogin && remote.capabilities.canRetry && !waiting && !preparing) ||
        (!remote.capabilities.canExport && remote.capabilities.canEnsure && !waiting &&
         (["absent","expired","blocked"].includes(remote.cloud.state) ||
          (remote.cloud.state === "queued" && remote.cloud.operationId === null)))) {
      const operationGeneration = local.localGeneration;
      const loginRecoveryId = local.loginRecovery?.id;
      const versions = remote.versions;
      local = await updateLocalState(state => {
        if (state.localGeneration !== operationGeneration || state.loginRecovery?.id !== loginRecoveryId ||
            !state.enabledIntent) return state;
        return { ...state,
          recovery: state.recovery?.generation === versions.generation && state.recovery.sessionVersion === versions.sessionVersion
            ? state.recovery : { id: crypto.randomUUID(), generation: versions.generation, sessionVersion: versions.sessionVersion },
          loginRecovery: needsLogin && state.loginRecovery
            ? { ...state.loginRecovery, stage: "refreshing" } : state.loginRecovery };
      });
      if (local.localGeneration !== operationGeneration || local.loginRecovery?.id !== loginRecoveryId ||
          !local.enabledIntent) return { outcome: "canceled" };
      const response = await api.operate(needsLogin ? "retry_session" : "ensure_session",remote,
        `${remote.identity.deviceId}:${remote.versions.generation}:${remote.versions.bindingEpoch}:${local.loginRecovery?.id ?? local.recovery!.id}`);
      local = await adopt(response.snapshot,local.localGeneration);
      remote = local.snapshot!;
    }
    if (!remote.capabilities.canExport || remote.cloud.state !== "ready" ||
        sameTuple(rejectedTuple, tupleForSnapshot(remote))) {
      await schedule(remote.presentation.nextCheckAt ?? Date.now()+PREPARING_SYNC_DELAY_MS);
      return { outcome: "partial" };
    }
    if (local.receipt && sameTuple(local.receipt,tupleForSnapshot(remote)) && local.localWriteState === "ready") {
      if (local.pendingAck) await ackCurrent(local);
      if (local.schoolAccess === "login_form_seen") await schedule(remote.presentation.nextCheckAt ?? Date.now()+PREPARING_SYNC_DELAY_MS);
      return { outcome: "success", noOp: true };
    }
    const generationFence = local.localGeneration;
    const envelope = await api.exportSession(remote);
    if (!sameTuple(envelope,tupleForSnapshot(remote)) || envelope.deviceId !== local.deviceId) throw new api.ApiFailure("SESSION_CHANGED");
    if (envelope.applyBefore <= Date.now()) throw new api.ApiFailure("STALE_SNAPSHOT");
    if ((await readLocalState()).localGeneration !== generationFence) return { outcome: "canceled" };
    await updateLocalState(state => state.localGeneration === generationFence
      ? { ...state, localWriteState: "writing" } : state);
    activeApply = {
      envelope,
      startedAt: Date.now(),
    };
    const applied = await applyEnvelope(envelope, { localGeneration: generationFence });
    const applyTelemetry = activeApply;
    activeApply = null;
    if (applied === "cancelled") {
      await updateLocalState((state) => state.localWriteState === "writing" ? { ...state,localWriteState:"idle" } : state);
      captureQuickloginOperation("cookie_apply", {
        outcome: "canceled",
        trigger: telemetryTrigger(reason),
        durationMs: durationFrom(applyTelemetry.startedAt),
        operationId: applyTelemetry.envelope.exportId,
      });
      return { outcome: "canceled", suppressSyncEvent: true };
    }
    captureQuickloginOperation("cookie_apply", {
      outcome: "success",
      trigger: telemetryTrigger(reason),
      durationMs: durationFrom(applyTelemetry.startedAt),
      operationId: applyTelemetry.envelope.exportId,
      verification: "unverified",
    });
    local = await updateLocalState((state) => {
      if (state.localGeneration !== generationFence || !state.enabledIntent) return state;
      const round = state.loginRecovery;
      const restoring = round?.stage === "restoring" &&
        (round.rejectedTuple === null || (state.schoolAccess !== "login_form_seen" && sameTuple(round.rejectedTuple, envelope)));
      const recovered = !round || (!round.failed && (restoring || !sameTuple(round.rejectedTuple, envelope)));
      return { ...state,receipt:{ deviceId:envelope.deviceId,generation:envelope.generation,
        bindingEpoch:envelope.bindingEpoch,credentialRevision:envelope.credentialRevision,
        sessionVersion:envelope.sessionVersion,exportId:envelope.exportId,result:"applied",verifiedAt:Date.now() },
        pendingAck:true,appliedVersion:envelope.sessionVersion,localWriteState:"ready",
        schoolAccess:recovered ? "unverified" : state.schoolAccess,
        loginRecovery:round && recovered ? { ...round,appliedExportId:envelope.exportId,
          stage: restoring ? "restoring" : "refreshing",
          rejectedTuple: restoring ? tupleForSnapshot(remote) : round.rejectedTuple,
          acknowledgedExportId:null } : round,
        recovery:null };
    });
    if (local.localGeneration === generationFence) await ackCurrent(local);
    return { outcome: "success", suppressSyncEvent: true };
  } catch (error) {
    const current=await readLocalState();
    if (current.deviceId !== local.deviceId || current.localGeneration !== local.localGeneration ||
        current.authGeneration !== local.authGeneration || current.authorization === "authorizing") {
      return { outcome: "canceled" };
    }
    await recordFailure(error);
    if (activeApply !== null) {
      captureQuickloginOperation("cookie_apply", {
        outcome: "failure",
        trigger: telemetryTrigger(reason),
        durationMs: durationFrom(activeApply.startedAt),
        operationId: activeApply.envelope.exportId,
        errorCode: telemetryErrorCode(error),
      });
      return { outcome: "failure", suppressSyncEvent: true };
    }
    throw error;
  }
}

async function runSync(reason: SyncReason): Promise<void> {
  const startedAt = Date.now();
  try {
    const result = await runSyncInner(reason);
    if (result.suppressSyncEvent) return;
    captureQuickloginOperation("sync", {
      outcome: result.outcome,
      trigger: telemetryTrigger(reason),
      durationMs: durationFrom(startedAt),
      ...(result.noOp ? { noOp: true } : {}),
    });
  } catch (error) {
    captureQuickloginOperation("sync", {
      outcome: "failure",
      trigger: telemetryTrigger(reason),
      durationMs: durationFrom(startedAt),
      errorCode: telemetryErrorCode(error),
    });
  }
}

export function sync(reason: SyncReason): Promise<void> {
  if (syncFlight) {
    if (reason === "user_retry" || reason === "enable" || reason === "login_form") pendingReasons.add(reason);
    return syncFlight;
  }
  syncFlight = withUpdateGuard(async () => {
    await runSync(reason);
    while (pendingReasons.size) {
      const next = pendingReasons.values().next().value!;
      pendingReasons.delete(next); await runSync(next);
    }
  }).finally(() => { syncFlight=null; });
  return syncFlight;
}

export async function setEnabled(enabled: boolean,expectedConnectIntentId?:string): Promise<boolean> {
  let accepted=false;
  const local = await updateLocalState((state) => {
    if (expectedConnectIntentId !== undefined && state.connectIntentId !== expectedConnectIntentId) return state;
    accepted=true;
    return { ...state,enabledIntent:enabled,
    connectIntentId:null,schoolAccess:"unverified",
    localGeneration:state.localGeneration+1,pendingCommand:{ id:crypto.randomUUID(),enabled },
    pendingOperation:enabled ? null : "disable",receipt:null,pendingAck:false,recovery:null,loginRecovery:null,
    localWriteState:"idle",localError:null };
  });
  if (!accepted) return false;
  if (!enabled) await clearOwnedCookies();
  if (local.deviceId) await sync("enable");
  return true;
}
export async function retryAutomaticNow(): Promise<void> {
  await updateLocalState((current) => ({ ...current,nextAttemptAt:null,localError:null,
    ...(current.loginRecovery?.failed ? {recovery:null,loginRecovery:{
      ...current.loginRecovery,id:crypto.randomUUID(),failed:false,appliedExportId:null,rejectedTuple:current.receipt,
      pages:current.loginRecovery.pages.map(page=>({...page,navigated:false})),
    }} : {}) }));
  await sync("user_retry");
}
