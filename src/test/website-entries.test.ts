// @vitest-environment node
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { pagePath } from "../../website/entries";
import config from "../../website/vite.config";

vi.mock("../../website/entries", async importOriginal => ({
  ...await importOriginal<typeof import("../../website/entries")>(),
  pages: ["faq.html", "faq/index.html"],
}));

it("retains both the standalone and directory pages as Vite inputs", () => {
  const inputs = Object.values(config.build?.rollupOptions?.input ?? {});
  expect(inputs).toEqual([resolve("website/faq.html"), resolve("website/faq/index.html")]);
});

it.each([
  ["index.html", "/"],
  ["faq/index.html", "/faq/"],
  ["reindex.html", "/reindex"],
  ["guides/topic-index.html", "/guides/topic-index"],
])("maps %s to its canonical path", (entry, path) => {
  expect(pagePath(entry)).toBe(path);
});
