import { readdir, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { pages } from "../website/entries.ts";
const root = resolve("website/dist");
const origin = "https://quicklogin.cqu.moe";
// Public URL of a built page under Wrangler's `auto-trailing-slash` handling.
const pageUrl = (source) => {
  const page = source === "index.html" ? "" : source.replace(/index\.html$/, "").replace(/\.html$/, "");
  return `${origin}/${page}`;
};

async function publicFiles(directory, prefix = "") {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = join(prefix, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`website output contains symlink: ${relative}`);
    if (entry.isDirectory()) result.push(...await publicFiles(new URL(`${entry.name}/`, directory), relative));
    else result.push(relative);
  }
  return result;
}

const distFiles = await publicFiles(new URL("../website/dist/", import.meta.url));
for (const name of distFiles) {
  if (/\.map$|(^|\/)\.env|\.pem$|\.key$/i.test(name)) {
    throw new Error(`forbidden website artifact file: ${name}`);
  }
  const content = await readFile(new URL(name, new URL("../website/dist/", import.meta.url)));
  if (/BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|client_secret|sourceMappingURL=/i.test(content)) {
    throw new Error(`forbidden website artifact content: ${name}`);
  }
}

const built = distFiles.filter((name) => name.endsWith(".html")).sort();
assert.ok(built.includes("404.html"), "Wrangler's 404-page handling requires website/dist/404.html");
// Every declared entry must have been emitted, and nothing else may be emitted as a page.
assert.deepEqual(
  built.filter((path) => !pages.includes(path)),
  [],
  "website/dist contains HTML pages that are not declared entries",
);
assert.deepEqual(
  pages.filter((path) => !built.includes(path)),
  [],
  "declared entries missing from website/dist",
);
const canonicalUrls = [];
for (const page of pages) {
  const source = await readFile(resolve(root, page), "utf8");
  const document = new JSDOM(source).window.document;
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  if (canonical) {
    assert.equal(canonical, pageUrl(page), `${page}: canonical does not match its own URL`);
    canonicalUrls.push(canonical);
  }
  assert.equal(
    document.querySelectorAll("h1").length,
    1,
    `${page}: needs one h1`,
  );
  assert.ok(
    document.querySelector('html[lang="zh-CN"]'),
    `${page}: missing language`,
  );
  assert.ok(!source.includes("<!-- header -->"), `${page}: missing navigation`);
  for (const node of document.querySelectorAll("[href], [src]")) {
    const target = node.getAttribute("href") ?? node.getAttribute("src");
    if (!target || /^(https?:|data:|mailto:)/.test(target)) continue;
    const url = new URL(target, `https://quicklogin.cqu.moe/${page}`);
    const path = resolve(
      root,
      `.${url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname}`,
    );
    assert.ok(path.startsWith(`${root}/`), "link escapes website");
    await stat(path);
    if (url.hash) {
      const linked = new JSDOM(await readFile(path, "utf8")).window.document;
      assert.ok(
        linked.getElementById(decodeURIComponent(url.hash.slice(1))),
        `${page}: missing ${target}`,
      );
    }
  }
}

const version = JSON.parse(await readFile("package.json", "utf8")).version;
const changelog = new JSDOM(await readFile(resolve(root, "changelog/index.html"), "utf8")).window.document;
const feed = new JSDOM(await readFile(resolve(root, "changelog/rss.xml"), "utf8"), { contentType: "application/xml" }).window.document;
assert.equal(changelog.querySelector("article")?.id, `v${version}`, "Changelog must include current version first");
assert.equal(feed.querySelector("item guid")?.textContent, `quicklogin-${version}`, "RSS must include current version first");
assert.equal(feed.querySelector("item description")?.textContent, [...changelog.querySelectorAll("article:first-of-type li")].map(node => node.textContent).join("\n"), "RSS and changelog notes must agree");

// Every canonical is a built page by construction, so the sitemap must be exactly that set.
const sitemap = new JSDOM(await readFile(resolve(root, "sitemap.xml"), "utf8"), { contentType: "application/xml" }).window.document;
const sitemapUrls = [...sitemap.querySelectorAll("url > loc")].map((node) => node.textContent?.trim() ?? "");
assert.deepEqual(sitemapUrls.sort(), canonicalUrls.sort(), "sitemap <loc> entries must equal the canonical URLs of built pages");
console.log(
  `website ok: ${pages.length} declared pages, ${built.length} HTML files in dist, navigation and local assets verified, ${sitemapUrls.length} sitemap URLs verified`,
);
