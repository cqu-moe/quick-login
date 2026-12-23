import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: chromium.executablePath(), headless: true });
try {
  const context = await browser.newContext();
  await context.route("**/*", route => route.request().url() === "https://sso.cqu.edu.cn/login"
    ? route.fulfill({ contentType: "text/html; charset=utf-8", body: '<div style="display:none"><form></form></div><nz-tabset><form id="normalLoginForm"><input type="text" aria-label="账号"><input type="password"><button>登录</button></form></nz-tabset>' })
    : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  await page.goto("https://sso.cqu.edu.cn/login");
  const cdp = await context.newCDPSession(page);
  const { frameTree } = await cdp.send("Page.getFrameTree");
  const { executionContextId } = await cdp.send("Page.createIsolatedWorld", {
    frameId: frameTree.frame.id, worldName: "quicklogin-content-test",
  });
  async function isolated(expression) {
    const result = await cdp.send("Runtime.evaluate", { expression, contextId: executionContextId,
      returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }
  await isolated(`globalThis.sent = []; globalThis.chrome = { runtime: {
    id: 'test-extension', onMessage: { addListener() {}, removeListener() {} },
    async sendMessage(message) {
      sent.push(message.type);
      if (message.type === 'RETRY_AUTOMATIC') return { kind: 'navigating' };
      return { kind: 'attention', message: '请重试。' };
    }
  } };`);
  await isolated(await readFile("dist/content.js", "utf8"));
  const retry = page.getByRole("button", { name: "重试快捷登录", exact: true });
  await retry.waitFor();
  await page.evaluate(() => {
    for (const button of document.querySelectorAll("#cqu-quicklogin-status button")) {
      button.dataset.action = "SWITCH_TO_MANAGED";
      button.click();
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
    document.querySelector("input").dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.deepEqual(await isolated("sent"), ["LOGIN_FORM_VISIBLE"]);
  await page.getByLabel("账号", { exact: true }).fill("synthetic-user");
  await page.getByText("如需手动登录，请先关闭 QuickLogin 开关。", { exact: true }).waitFor();
  assert.deepEqual(await isolated("sent"), ["LOGIN_FORM_VISIBLE"]);
  await retry.press("Enter");
  await page.getByText("正在恢复快捷登录，请稍候。", { exact: true }).waitFor();
  assert.deepEqual(await isolated("sent"), ["LOGIN_FORM_VISIBLE", "RETRY_AUTOMATIC"]);
  console.log("PASS: synthetic actions blocked, typing leaves sync enabled, trusted retry works");
} finally {
  await browser.close();
}
