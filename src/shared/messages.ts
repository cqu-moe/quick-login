export type BackgroundMessage =
  | { type: "SYNC" }
  | { type: "CHECK_STATE" }
  | { type: "RETRY_LOCAL" }
  | { type: "OPEN_EXTENSION_SETTINGS" }
  | { type: "CHECK_EXTENSION_UPDATE" }
  | { type: "LOGIN" }
  | { type: "SET_ENABLED"; enabled: boolean }
  | { type: "OPEN_SETTINGS" }
  | { type: "GET_UI_STATE" };

export type ExtensionUpdateStatus = chrome.runtime.RequestUpdateCheckResult["status"] | "failed" | "manual_update";

export const CONTENT_MESSAGE_TYPES = [
  "LOGIN_FORM_VISIBLE", "CHECK_STATE", "RETRY_AUTOMATIC", "OPEN_SETTINGS",
  "LOGIN", "OPEN_EXTENSION_SETTINGS", "CHECK_EXTENSION_UPDATE", "GET_UI_STATE",
] as const;

export type ContentMessage = { type: typeof CONTENT_MESSAGE_TYPES[number] };

export type ContentAction =
  | "RETRY_AUTOMATIC"
  | "OPEN_SETTINGS"
  | "LOGIN"
  | "OPEN_EXTENSION_SETTINGS"
  | "CHECK_EXTENSION_UPDATE";

export type LoginRecoveryResult =
  | { kind: "idle" }
  | { kind: "recovering"; message: string; action?: { type: ContentAction; label: string } | null }
  | { kind: "navigating" }
  | { kind: "attention"; message: string; action?: { type: ContentAction; label: string } | null };
