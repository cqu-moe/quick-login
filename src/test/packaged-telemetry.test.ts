// @vitest-environment node
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, onTestFinished } from "vitest";

it.each([
  { token: "", host: "", error: null },
  { token: "synthetic-package-token", host: "", error: null },
  { token: "synthetic-package-token", host: "https://review.invalid", error: "unexpected telemetry endpoint: https://review.invalid/e/" },
  { token: "synthetic-package-token", host: "https://p.cqu.moe/retired", error: "unexpected telemetry endpoint: https://p.cqu.moe/retired/e/" },
])("verifies telemetry in the built service worker (token=$token, host=$host)", ({ token, host, error }) => {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const dist = mkdtempSync(join(scratch, "package-telemetry-"));
  onTestFinished(() => rmSync(dist, { recursive: true, force: true }));
  const vite = fileURLToPath(new URL("./bin/vite.js", import.meta.resolve("vite/package.json")));
  const built = spawnSync(process.execPath, [vite, "build", "--outDir", dist], {
    encoding: "utf8", env: { ...process.env, NODE_ENV: "production", VITE_POSTHOG_PROJECT_TOKEN: token, VITE_POSTHOG_HOST: host },
  });
  expect(built.status, built.stderr).toBe(0);
  // A listener for an unrelated message can be registered after the popup handler.
  const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
  appendFileSync(join(dist, manifest.background.service_worker), `
    chrome.runtime.onMessage.addListener((message, _sender, reply) => {
      if (message.type === "PING") reply("pong");
      return false;
    });
  `);
  function verifyArtifact() {
    const checked = spawnSync(process.execPath, ["scripts/check-package.mjs", dist], { encoding: "utf8" });
    expect(checked.status, checked.stderr).toBe(error ? 1 : 0);
    if (error) expect(checked.stderr).toContain(error);
  }

  const info = join(dist, "build-info.json");
  const { telemetryEnabled, ...legacyInfo } = JSON.parse(readFileSync(info, "utf8"));
  expect(telemetryEnabled).toBe(Boolean(token));
  writeFileSync(info, JSON.stringify(legacyInfo));
  verifyArtifact();
  writeFileSync(info, JSON.stringify({ ...legacyInfo, telemetryEnabled }));
  verifyArtifact();
}, 20_000);
