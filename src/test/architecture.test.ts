// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { parseSync } from "vite";
import { expect, it } from "vitest";

function productionFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .map(name => join(root, name))
    .filter(file => /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith(".d.ts") &&
      !file.includes(".test.") && !file.startsWith("src/test/"));
}

function owner(file: string): string {
  return file.startsWith("website/") ? "website" : file.split("/")[1];
}

function dependencies(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const parsed = parseSync(file, source);
  expect(parsed.errors, file).toHaveLength(0);
  const { staticImports, staticExports, dynamicImports } = parsed.module;
  const requests = staticImports.map(entry => entry.moduleRequest.value);
  for (const declaration of staticExports) {
    for (const entry of declaration.entries) {
      if (entry.moduleRequest) requests.push(entry.moduleRequest.value);
    }
  }
  for (const { moduleRequest: { start, end } } of dynamicImports) {
    const literal = source.slice(start, end);
    if (!/^(['"])[^'"]+\1$/.test(literal)) throw new Error(`Inspect dynamic import in ${file}: ${literal}`);
    requests.push(literal.slice(1, -1));
  }
  return requests.filter(request => request.startsWith(".")).map(request => {
    const base = normalize(join(dirname(file), request));
    return [base, base + ".ts", base + ".tsx", base + ".js", join(base, "index.ts")]
      .find(candidate => existsSync(candidate) && /\.[^/]+$/.test(candidate)) ?? base;
  });
}

it("keeps production imports within their runtime or shared code and free of cycles", () => {
  const files = [...productionFiles("src"), ...productionFiles("website/src")];
  const graph = new Map(files.map(file => [file, dependencies(file)]));
  const visited = new Set<string>();
  const path: string[] = [];
  const violations: string[] = [];
  function visit(file: string) {
    if (path.includes(file)) {
      violations.push([...path.slice(path.indexOf(file)), file].join(" -> "));
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    path.push(file);
    for (const target of graph.get(file) ?? []) {
      if (owner(target) !== owner(file) && owner(target) !== "shared") {
        violations.push(`${file} -> ${target}`);
      }
      if (graph.has(target)) visit(target);
    }
    path.pop();
  }
  for (const file of files) visit(file);
  expect(violations).toEqual([]);
});
