// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { BuildEnvironment, createIdResolver, parseSync, resolveConfig, Visitor } from "vite";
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
  const requests: string[] = [];
  const add = ({ source }: { source: { value: string } | null }) => {
    if (source?.value.startsWith(".")) requests.push(source.value);
  };
  new Visitor({
    ImportDeclaration: add,
    ExportAllDeclaration: add,
    ExportNamedDeclaration: add,
    TSImportType: add,
    MemberExpression({ object, property, computed }) {
      if (object.type === "MetaProperty" && object.meta.name === "import" &&
          !computed && property.type === "Identifier" && property.name === "glob") {
        throw new Error(`${file}: use explicit imports so architecture tests can check every glob dependency`);
      }
    },
    ImportExpression({ source: argument }) {
      if (argument.type !== "Literal" || typeof argument.value !== "string") {
        throw new Error(`Cannot resolve ${file} dynamic import: ${source.slice(argument.start, argument.end)}`);
      }
      add({ source: argument });
    },
  }).visit(parsed.program);
  return requests;
}

async function dependencyGraph(root: string, files: string[]): Promise<Map<string, string[]>> {
  const config = await resolveConfig({ root, configFile: false, envDir: false }, "build");
  const resolveId = createIdResolver(config);
  const environment = new BuildEnvironment("client", config);
  const graph = new Map<string, string[]>();
  for (const file of files) {
    const importer = join(root, file);
    const targets: string[] = [];
    for (const request of localImports(file, readFileSync(importer, "utf8"))) {
      const target = await resolveId(environment, request, importer);
      if (!target) throw new Error(`Cannot resolve ${file} import: ${request}`);
      targets.push(relative(root, target).split(sep).join("/"));
    }
    graph.set(file, targets);
  }
  return graph;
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

it("keeps local production imports within their runtime or shared code and free of cycles", async () => {
  const files = [...productionFiles("src"), ...productionFiles("website/src")];
  const graph = await dependencyGraph(process.cwd(), files);
  expect(violations(graph)).toEqual([]);
});

it("includes type imports, re-exports and lazy modules in the graph", () => {
  const source = 'import type { T } from "./a"; export * from "./b"; const load = () => import("./c");';
  expect(localImports("module.ts", source)).toEqual(["./a", "./b", "./c"]);
});

it("rejects untracked Vite glob imports", () => {
  expect(() => localImports("src/shared/a.ts", 'export const modules = import.meta.glob("../background/*.ts", { eager: true });'))
    .toThrow("src/shared/a.ts: use explicit imports");
});

it("detects a cross-runtime import type that closes a cycle through emitted JS names", async () => {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "architecture-test-"));
  const background = "src/background/a.ts", shared = "src/shared/b.ts";
  try {
    mkdirSync(join(root, "src/background"), { recursive: true });
    mkdirSync(join(root, "src/shared"), { recursive: true });
    writeFileSync(join(root, background), 'import "../shared/b.js"; export type T = string;');
    writeFileSync(join(root, shared), 'export type U = import("../background/a.js").T;');
    const graph = await dependencyGraph(root, [background, shared]);
    expect(violations(graph)).toEqual([
      `${shared} -> ${background}`, `${background} -> ${shared} -> ${background}`,
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
