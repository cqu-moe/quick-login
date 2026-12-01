// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { posix, sep } from "node:path";
import { parseSync } from "vite";
import { expect, it } from "vitest";

function productionFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .map(name => posix.join(root, name.split(sep).join("/")))
    .filter(file => /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith(".d.ts") &&
      !file.includes(".test.") && !file.startsWith("src/test/"));
}

function localImports(file: string, source: string): string[] {
  const parsed = parseSync(file, source);
  expect(parsed.errors, file).toEqual([]);
  const { staticImports, staticExports, dynamicImports } = parsed.module;
  const requests = staticImports.map(entry => entry.moduleRequest.value);
  for (const declaration of staticExports) {
    for (const entry of declaration.entries) {
      if (entry.moduleRequest) requests.push(entry.moduleRequest.value);
    }
  }
  for (const { moduleRequest: { start, end } } of dynamicImports) {
    const expression = source.slice(start, end);
    const literal = /^(['"])([^'"]+)\1$/.exec(expression);
    if (!literal) throw new Error(`Cannot resolve ${file} dynamic import: ${expression}`);
    requests.push(literal[2]);
  }
  return requests.filter(request => request.startsWith("."));
}

function owner(file: string): string {
  return file.startsWith("website/") ? "website" : file.split("/")[1];
}

function violations(graph: Map<string, string[]>): string[] {
  const result: string[] = [];
  const visited = new Set<string>();
  const path: string[] = [];
  function visit(file: string) {
    if (path.includes(file)) {
      result.push([...path.slice(path.indexOf(file)), file].join(" -> "));
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    path.push(file);
    for (const target of graph.get(file) ?? []) {
      if (owner(target) !== owner(file) && owner(target) !== "shared") result.push(`${file} -> ${target}`);
      if (graph.has(target)) visit(target);
    }
    path.pop();
  }
  for (const file of graph.keys()) visit(file);
  return result;
}

it("keeps local production imports within their runtime or shared code and free of cycles", () => {
  const files = new Set([...productionFiles("src"), ...productionFiles("website/src")]);
  const graph = new Map<string, string[]>();
  for (const file of files) {
    const targets = localImports(file, readFileSync(file, "utf8")).map(request => {
      const base = posix.join(posix.dirname(file), request);
      const extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts", ".cjs", ".cts"];
      const candidates = [base, ...extensions.map(ext => base + ext), ...extensions.map(ext => base + "/index" + ext)];
      return candidates.find(candidate => files.has(candidate)) ?? base;
    });
    graph.set(file, targets);
  }
  expect(violations(graph)).toEqual([]);
});

it("includes type imports, re-exports and lazy modules in the graph", () => {
  const source = 'import type { T } from "./a"; export * from "./b"; const load = () => import("./c");';
  expect(localImports("module.ts", source)).toEqual(["./a", "./b", "./c"]);
});

it("detects a forbidden dependency even when it also closes a cycle", () => {
  const background = "src/background/a.ts", shared = "src/shared/b.ts";
  expect(violations(new Map([[background, [shared]], [shared, [background]]]))).toEqual([
    `${shared} -> ${background}`, `${background} -> ${shared} -> ${background}`,
  ]);
});
