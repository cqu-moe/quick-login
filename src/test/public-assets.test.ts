// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";
import { expect, it, onTestFinished } from "vitest";

it.each([
  ["vite.config.ts", "popup.html"],
  ["website/vite.config.ts", "index.html"],
])("requires scripts and pages to go through %s", async (config, entry) => {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const directory = mkdtempSync(join(scratch, "public-assets-"));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
  const publicDir = join(directory, "public");
  mkdirSync(join(publicDir, "nested"), { recursive: true });
  const page = join(directory, entry);
  writeFileSync(page, '<script type="module" src="/nested/entry.mjs"></script>');
  writeFileSync(join(publicDir, "nested/entry.mjs"), 'import "./format.js";');
  writeFileSync(join(publicDir, "nested/format.js"), 'import "./entry.mjs";');
  const buildPage = () => build({
    configFile: resolve(config), root: directory, publicDir, logLevel: "silent",
    build: { write: false, rolldownOptions: { input: page } },
  });
  await expect(buildPage()).rejects.toThrow(/entry\.mjs|format\.js/);
  rmSync(join(publicDir, "nested/entry.mjs"));
  rmSync(join(publicDir, "nested/format.js"));
  writeFileSync(page, '<script type="module" src="./entry.mjs"></script>');
  writeFileSync(join(directory, "entry.mjs"), 'document.body.dataset.ready = "true";');
  writeFileSync(join(publicDir, "nested/logo.svg"), "<svg/>");
  const unchecked = join(publicDir, "nested/page.html");
  writeFileSync(unchecked, '<script type="module">void import(document.body.dataset.module)</script>');
  await expect(buildPage()).rejects.toThrow("page.html");
  rmSync(unchecked);
  await expect(buildPage()).resolves.toBeDefined();
});
