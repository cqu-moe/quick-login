export type BackgroundMessage =
  | { type: "SYNC" }
  | { type: "CHECK_STATE" }
  | { type: "RETRY_LOCAL" }
  | { type: "OPEN_EXTENSION_SETTINGS" }
  | { type: "CHECK_EXTENSION_UPDATE" }
  | { type: "OPEN_SCHOOL_MANUAL" }
  | { type: "LOGIN" }
  | { type: "SET_ENABLED"; enabled: boolean }
  | { type: "ENTER_MANUAL" }
  | { type: "RESUME" }
  | { type: "SWITCH_TO_MANAGED" }
  | { type: "OPEN_SETTINGS" }
  | { type: "GET_UI_STATE" };

export type ExtensionUpdateStatus = chrome.runtime.RequestUpdateCheckResult["status"] | "failed" | "manual_update";

export const CONTENT_MESSAGE_TYPES = [
  "LOGIN_FORM_VISIBLE", "CHECK_STATE", "ENTER_MANUAL", "RETRY_AUTOMATIC", "OPEN_SETTINGS",
  "LOGIN", "OPEN_EXTENSION_SETTINGS", "CHECK_EXTENSION_UPDATE", "GET_UI_STATE",
] as const;

export type ContentMessage = { type: typeof CONTENT_MESSAGE_TYPES[number] };

export type ContentAction =
  | "ENTER_MANUAL"
  | "RETRY_AUTOMATIC"
  | "OPEN_SETTINGS"
  | "LOGIN"
  | "OPEN_EXTENSION_SETTINGS"
  | "CHECK_EXTENSION_UPDATE";

export type LoginRecoveryResult =
  | { kind: "idle" }
  | { kind: "recovering"; message: string; action?: { type: ContentAction; label: string } | null }
  | { kind: "navigating" }
  | { kind: "manual_required"; message: string; action?: { type: ContentAction; label: string } | null };

export const MANUAL_MODE: LoginRecoveryResult = {
  kind: "manual_required",
  message: "已切换为手动登录，可直接在下方输入。",
  action: { type: "RETRY_AUTOMATIC", label: "恢复快捷登录" },
};
