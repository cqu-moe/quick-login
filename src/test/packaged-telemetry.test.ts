// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, onTestFinished } from "vitest";

it.each([
  { token: "", host: "", accepted: true },
  { token: "synthetic-package-token", host: "", accepted: true },
  { token: "synthetic-package-token", host: "https://review.invalid", accepted: false },
])("verifies telemetry in the built service worker (token=$token, host=$host)", ({ token, host, accepted }) => {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const dist = mkdtempSync(join(scratch, "package-telemetry-"));
  onTestFinished(() => rmSync(dist, { recursive: true, force: true }));
  const vite = fileURLToPath(new URL("./bin/vite.js", import.meta.resolve("vite/package.json")));
  const built = spawnSync(process.execPath, [vite, "build", "--outDir", dist], {
    encoding: "utf8", env: { ...process.env, NODE_ENV: "production", VITE_POSTHOG_PROJECT_TOKEN: token, VITE_POSTHOG_HOST: host },
  });
  expect(built.status, built.stderr).toBe(0);
  function verifyArtifact() {
    const checked = spawnSync(process.execPath, ["scripts/check-package.mjs", dist], { encoding: "utf8" });
    expect(checked.status, checked.stderr).toBe(accepted ? 0 : 1);
    if (!accepted) expect(checked.stderr).toContain("unexpected telemetry origin: https://review.invalid");
  }

  const info = join(dist, "build-info.json");
  const { telemetryEnabled, ...legacyInfo } = JSON.parse(readFileSync(info, "utf8"));
  expect(telemetryEnabled).toBe(Boolean(token));
  verifyArtifact();
  writeFileSync(info, JSON.stringify(legacyInfo));
  verifyArtifact();
});
