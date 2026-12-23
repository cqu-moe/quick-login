import type { ContentAction, LoginRecoveryResult } from "../shared/messages";

const BANNER_ID = "cqu-quicklogin-status";
const actionsByButton = new WeakMap<HTMLButtonElement, ContentAction>();
type ActionSpec = { type: ContentAction; label: string };

export function renderStatusBanner(
  document: Document,
  result: LoginRecoveryResult,
  send: (type: ContentAction) => void
): void {
  const existing = document.getElementById(BANNER_ID);
  if (result.kind === "idle") { existing?.remove(); return; }
  const message = result.kind === "navigating" ? "正在恢复快捷登录，请稍候。" : result.message;
  const action = result.kind === "navigating" ? null : result.action === undefined && result.kind === "attention"
    ? { type: "RETRY_AUTOMATIC" as const, label: "重试快捷登录" } : result.action;
  if (existing) {
    const text = existing.querySelector("span")!;
    if (text.textContent !== message) text.textContent = message;
    syncAction(existing, action, send);
    return;
  }

  const banner = document.createElement("section");
  banner.id = BANNER_ID;
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  banner.style.cssText = [
    "box-sizing:border-box", "margin:12px 0", "padding:12px 14px",
    "border:1px solid #d6d9de", "border-left:3px solid #1f6f55",
    "background:#fff", "color:#202326", "font:14px/1.5 system-ui,sans-serif",
  ].join(";");

  const text = document.createElement("span");
  text.textContent = message;
  const style = document.createElement("style");
  style.textContent = `
    #${BANNER_ID} button { transition: transform 150ms cubic-bezier(.25,.46,.45,.94); }
    #${BANNER_ID} button[hidden] { display: none !important; }
    #${BANNER_ID} button[aria-disabled="true"] { opacity: .65; cursor: wait !important; }
    #${BANNER_ID} button:active:not(:focus-visible) { transform: scale(.97); }
    #${BANNER_ID} button:focus-visible { outline: 2px solid #1f6f55; outline-offset: 3px; transition: none; }
    @media (prefers-reduced-motion: reduce) {
      #${BANNER_ID} button { transition: none; }
      #${BANNER_ID} button:active:not(:focus-visible) { transform: none; }
    }
  `;
  const hint = document.createElement("div");
  hint.textContent = "如需手动登录，请先关闭 QuickLogin 开关。";
  banner.tabIndex = -1;
  banner.append(style, text, hint);
  syncAction(banner, action, send);

  // The school places hidden helper forms before the visible QR/password tabs.
  const anchor = document.querySelector("#normalLoginForm")?.closest("nz-tabset") ?? document.querySelector("form");
  anchor?.parentElement?.insertBefore(banner, anchor);
}

function syncAction(banner: HTMLElement, action: ActionSpec | null | undefined, send: (type: ContentAction) => void): void {
  let button = banner.querySelector("button");
  if (!action) {
    if (button && button === document.activeElement) banner.focus({ preventScroll: true });
    if (button) actionsByButton.delete(button);
    button?.remove();
    return;
  }
  if (!button || !actionsByButton.has(button)) {
    button = document.createElement("button");
    button.type = "button";
    button.style.cssText = [
      "display:block", "margin-top:10px", "min-height:44px", "padding:8px 12px",
      "border:1px solid #b8bec6", "border-radius:6px", "background:#f7f8f9", "color:#202326",
      "font:600 14px/1 system-ui,sans-serif", "touch-action:manipulation", "cursor:pointer",
    ].join(";");
    const control = button;
    control.addEventListener("click", event => {
      const type = actionsByButton.get(control);
      if (event.isTrusted && type) send(type);
    });
    banner.append(button);
  }
  button.dataset.action = action.type;
  if (button.textContent !== action.label) button.textContent = action.label;
  actionsByButton.set(button, action.type);
}
