import { isSchoolLoginUrl } from "../shared/school-login";
import { requestConnection } from "./connection";
import {
  retryAutomaticNow,
  setEnabled,
  sync,
} from "./sync";
import { readLocalState, updateLocalState } from "./storage";
import { CONTENT_MESSAGE_TYPES, type BackgroundMessage, type ContentMessage, type ContentAction, type LoginRecoveryResult } from "../shared/messages";
import { config } from "../shared/config";
import { localReport } from "./local-report";
import { recordFailure } from "./sync";
import { derivePopupView, type PopupInput } from "../shared/popup-view";
import type { LocalState } from "../shared/contracts";
import { navigateRecoveredPage, observeSchoolLogin } from "./school-recovery";
import { derivePresentation } from "../shared/protocol-v3.generated";
import { checkForExtensionUpdate, withUpdateGuard } from "./updates";
import {
  captureQuickloginOperation,
  durationFrom,
  telemetryErrorCode,
  type QuickLoginOperation,
} from "./posthog";

const loginFormFlights = new Map<string, Promise<LoginRecoveryResult>>();

function popupInput(state: LocalState): PopupInput {
  const { enabledIntent, ...report } = localReport(state);
  return { deviceId:state.deviceId,snapshot:state.snapshot,
    local: {
      ...report,
      ...(state.deviceId ? { enabledIntent } : {}),
      authorization: state.authorization,
      observation: state.observation,
      protocolSupport: state.protocolSupport,
      pendingAck: state.pendingAck,
    },
    awaitingSchoolPage: !!state.loginRecovery?.appliedExportId && state.loginRecovery.pages.some(page => !page.navigated),
    recoveryFailed:state.schoolAccess === "login_form_seen" && (!state.loginRecovery || state.loginRecovery.failed),
    connecting:state.connectIntentId !== null,pendingEnabled:state.pendingCommand?.enabled,
    lastError:state.localError,lastConfirmedAt:state.lastConfirmedAt,nextAttemptAt:state.nextAttemptAt };
}

function validSsoSender(sender: chrome.runtime.MessageSender): sender is chrome.runtime.MessageSender & {
  tab: chrome.tabs.Tab & { id: number };
  url: string;
} {
  if (sender.id !== chrome.runtime.id || !sender.tab || sender.tab.id === undefined || !sender.url) return false;
  return isSchoolLoginUrl(new URL(sender.url));
}

async function processContentMessage(
  message: ContentMessage,
  sender: chrome.runtime.MessageSender
): Promise<LoginRecoveryResult> {
  if (!validSsoSender(sender)) throw new Error("FORBIDDEN");
  if (["OPEN_SETTINGS","LOGIN","OPEN_EXTENSION_SETTINGS","CHECK_EXTENSION_UPDATE"].includes(message.type)) {
    await handleMessage(message as BackgroundMessage);
    return processContentMessage({type:"GET_UI_STATE"},sender);
  }
  const page = {tabId:sender.tab.id,documentId:sender.documentId ?? null};
  if (message.type === "RETRY_AUTOMATIC") {
    await updateLocalState(state => ({ ...state, recovery: null, loginRecovery: null, nextAttemptAt: null }));
  }
  const isObservation = message.type === "LOGIN_FORM_VISIBLE" || message.type === "RETRY_AUTOMATIC";
  if (isObservation) await observeSchoolLogin(page);
  let after = await readLocalState();
  if (after.loginRecovery?.failed) {
    return {kind:"attention",message:"学校仍要求登录，请重试快捷登录。"};
  }
  if ((!after.enabledIntent || !after.deviceId) && !["authorizing","reconnect_required","revoked"].includes(after.authorization)) return {kind:"idle"};
  if (await navigateRecoveredPage(page,sender.url)) {
    return { kind: "navigating" };
  }
  if (message.type !== "GET_UI_STATE") {
    // UI requests never wait on school/network work. Safe notifications carry progress.
    void sync(message.type === "RETRY_AUTOMATIC" ? "user_retry" : isObservation ? "login_form" : "popup").catch(recordFailure);
  }
  after = await readLocalState();
  const view = derivePopupView(popupInput(after));
  const actionTypes: Record<typeof view.actions[number], ContentAction> = {
    login:"LOGIN",open_settings:"OPEN_SETTINGS",retry:"RETRY_AUTOMATIC",retry_local:"RETRY_AUTOMATIC",
    update:"CHECK_EXTENSION_UPDATE",fix_permissions:"OPEN_EXTENSION_SETTINGS",
  };
  const action=view.actions[0];
  return {kind:view.tone === "busy" ? "recovering" : "attention",message:[view.heading,view.description].filter(Boolean).join("。"),
    action:action ? {type:actionTypes[action],label:view.actionLabel!} : null};
}

export function handleContentMessage(
  input: unknown,
  sender: chrome.runtime.MessageSender
): Promise<LoginRecoveryResult> {
  if (typeof input !== "object" || input === null || !("type" in input) ||
      !CONTENT_MESSAGE_TYPES.some(type => type === input.type)) return Promise.reject(new Error("FORBIDDEN"));
  const message = input as ContentMessage;
  if (message.type !== "LOGIN_FORM_VISIBLE" || !validSsoSender(sender)) {
    return processContentMessage(message, sender);
  }
  const key = `${sender.tab.id}:${sender.documentId ?? sender.url}`;
  const existing = loginFormFlights.get(key);
  if (existing) return existing;
  const flight = processContentMessage(message, sender).finally(() => {
    if (loginFormFlights.get(key) === flight) loginFormFlights.delete(key);
  });
  loginFormFlights.set(key, flight);
  return flight;
}

export async function handleMessage(message: BackgroundMessage) {
  const tracked = async (
    name: QuickLoginOperation,
    operation: () => Promise<unknown>,
    noOp?: (result: unknown) => boolean
  ) => {
    const startedAt = Date.now();
    try {
      const result = await operation();
      captureQuickloginOperation(name, {
        outcome: "success",
        trigger: "user",
        durationMs: durationFrom(startedAt),
        ...(noOp?.(result) ? { noOp: true } : {}),
      });
      return result;
    } catch (error) {
      captureQuickloginOperation(name, {
        outcome: "failure",
        trigger: "user",
        durationMs: durationFrom(startedAt),
        errorCode: telemetryErrorCode(error),
      });
      throw error;
    }
  };
  const launch = (
    name: QuickLoginOperation,
    operation: () => Promise<unknown>,
    noOp?: (result: unknown) => boolean
  ) => {
    void withUpdateGuard(() => tracked(name, operation, noOp).catch(recordFailure));
    return { accepted:true };
  };
  switch (message.type) {
    case "LOGIN": return requestConnection();
    case "SET_ENABLED":
      if (typeof message.enabled !== "boolean") throw new Error("INVALID_REQUEST");
      return launch(
        message.enabled ? "enable" : "disable",
        () => setEnabled(message.enabled),
        result => result === false
      );
    case "OPEN_SETTINGS": {
      const state = await readLocalState();
      const url = new URL("/settings/cqu", config.authOrigin);
      if (state.deviceId) url.searchParams.set("quickloginDevice", state.deviceId);
      if (state.deviceId && state.authorization === "reconnect_required") url.searchParams.set("quickloginReconnect","1");
      const presentation=derivePresentation(state.snapshot,{authorization:state.authorization,observation:state.observation});
      if (presentation.actionTarget) {
        const target=new URL(presentation.actionTarget,config.authOrigin);
        for (const [key,value] of target.searchParams) url.searchParams.set(key,value);
      }
      await chrome.tabs.create({ url: url.toString() });
      return { ok: true };
    }
    case "OPEN_EXTENSION_SETTINGS":
      await chrome.tabs.create({url:`chrome://extensions/?id=${chrome.runtime.id}`}); return {ok:true};
    case "CHECK_EXTENSION_UPDATE": {
      const updateStatus = await checkForExtensionUpdate();
      if (updateStatus === "manual_update") await chrome.tabs.create({url:`chrome://extensions/?id=${chrome.runtime.id}`});
      return { ok: true, updateStatus };
    }
    case "SYNC": void retryAutomaticNow().catch(recordFailure); return { accepted:true };
    case "CHECK_STATE":
    case "RETRY_LOCAL": void sync("popup").catch(recordFailure); return { accepted: true };
    case "GET_UI_STATE": {
      const state = await readLocalState();
      return popupInput(state);
    }
  }
}
