import { expect, it } from "vitest";
import { pagePath } from "../../website/entries";

it.each([
  ["index.html", "/"],
  ["faq/index.html", "/faq/"],
  ["reindex.html", "/reindex"],
  ["guides/topic-index.html", "/guides/topic-index"],
])("maps %s to its canonical path", (entry, path) => {
  expect(pagePath(entry)).toBe(path);
});
