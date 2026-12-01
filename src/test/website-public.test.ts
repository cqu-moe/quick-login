// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";
import { expect, it, onTestFinished } from "vitest";

it("requires website scripts to go through the module build", async () => {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const directory = mkdtempSync(join(scratch, "website-public-"));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
  const publicDir = join(directory, "public");
  mkdirSync(join(publicDir, "nested"), { recursive: true });
  const page = join(directory, "index.html");
  writeFileSync(page, '<script type="module" src="/nested/entry.mjs"></script>');
  writeFileSync(join(publicDir, "nested/entry.mjs"), "void import(document.body.dataset.module);");
  const buildSite = () => build({
    configFile: resolve("website/vite.config.ts"), root: directory, publicDir, logLevel: "silent",
    build: { write: false, rolldownOptions: { input: page } },
  });
  await expect(buildSite()).rejects.toThrow("nested/entry.mjs");
  rmSync(join(publicDir, "nested/entry.mjs"));
  writeFileSync(page, '<script type="module" src="./entry.mjs"></script>');
  writeFileSync(join(directory, "entry.mjs"), 'document.body.dataset.ready = "true";');
  writeFileSync(join(publicDir, "nested/logo.svg"), "<svg/>");
  const unchecked = join(publicDir, "nested/page.html");
  writeFileSync(unchecked, '<script type="module">void import(document.body.dataset.module)</script>');
  await expect(buildSite()).rejects.toThrow("nested/page.html");
  rmSync(unchecked);
  await expect(buildSite()).resolves.toBeDefined();
});
