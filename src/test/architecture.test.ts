// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { API, type Project } from "typescript/unstable/sync";
import { SyntaxKind } from "typescript/unstable/ast";
import { isStringLiteral } from "typescript/unstable/ast/is";
import { BuildEnvironment, createIdResolver, parseSync, resolveConfig, transformWithOxc, Visitor } from "vite";
import { expect, it, onTestFinished } from "vitest";

function productionFiles(root: string, directory: string): string[] {
  return readdirSync(join(root, directory), { recursive: true, encoding: "utf8" })
    .map(name => posix.join(directory, name.split(sep).join("/")))
    .filter(file => /\.[cm]?[jt]sx?$/.test(file) &&
      !file.includes(".test.") && !file.startsWith("src/test/"));
}

function runtimeImports(file: string, source: string): string[] {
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

// TypeScript sees declarations and imports erased by the browser build.
function compilerTargets(project: Project, importer: string, runtimeRequests: string[]): string[] {
  const file = project.program.getSourceFile(importer);
  if (!file) return [];
  const imports = file.imports.filter(isStringLiteral).filter(node => node.text.startsWith("."));
  const symbols = project.checker.getSymbolAtLocation(imports);
  const targets: string[] = [];
  for (const [index, symbol] of symbols.entries()) {
    if (!symbol && !runtimeRequests.includes(imports[index].text)) {
      throw new Error(`Cannot resolve ${importer} type dependency: ${imports[index].text}`);
    }
    // Ambient asset declarations describe non-code imports such as CSS.
    const declaration = symbol?.declarations.find(node => node.kind === SyntaxKind.SourceFile);
    if (declaration) targets.push(declaration.resolve(project)!.getSourceFile().fileName);
  }
  return targets;
}

async function dependencyGraph(root: string, configs: string[]): Promise<Map<string, string[]>> {
  const config = await resolveConfig({ root, configFile: false, envDir: false }, "build");
  const resolveId = createIdResolver(config);
  const environment = new BuildEnvironment("client", config);
  const compiler = new API({ cwd: root });
  const graph = new Map<string, string[]>();
  try {
    const snapshot = compiler.updateSnapshot({ openProjects: configs.map(config => join(root, config)) });
    for (const project of snapshot.getProjects()) {
      const directory = relative(root, join(dirname(project.configFileName), "src"));
      for (const file of productionFiles(root, directory)) {
        const importer = join(root, file);
        let requests: string[] = [];
        if (!/\.d\.[cm]?ts$/.test(file)) {
          const { code } = await transformWithOxc(readFileSync(importer, "utf8"), importer, { sourcemap: false });
          requests = runtimeImports(file, code);
        }
        const targets = compilerTargets(project, importer, requests);
        for (const request of requests) {
          const target = await resolveId(environment, request, importer);
          if (!target) throw new Error(`Cannot resolve ${file} runtime import: ${request}`);
          targets.push(target);
        }
        graph.set(file, [...new Set(targets.map(target => relative(root, target).split(sep).join("/")))]);
      }
    }
    return graph;
  } finally {
    compiler.close();
  }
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
  for (const file of [...graph.keys()].sort()) visit(file);
  return result;
}

it("keeps local production imports within their runtime or shared code and free of cycles", async () => {
  const graph = await dependencyGraph(process.cwd(), ["tsconfig.json", "website/tsconfig.json"]);
  expect(violations(graph)).toEqual([]);
});

it("includes static imports, re-exports and lazy modules in emitted code", () => {
  const source = 'import "./a"; export * from "./b"; const load = () => import("./c");';
  expect(runtimeImports("module.ts", source)).toEqual(["./a", "./b", "./c"]);
});

function fixture(files: Record<string, string>): string {
  const scratch = join(process.cwd(), ".e2e");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "architecture-test-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ extends: join(process.cwd(), "tsconfig.json"), include: ["src"] }));
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), source);
  }
  return root;
}

it("resolves declarations and browser modules independently when checking boundaries and cycles", async () => {
  const background = "src/background/a.ts", shared = "src/shared/b.ts", types = "src/shared/types.d.ts";
  const inline = "src/shared/inline.ts", runtime = "src/shared/runtime.ts", js = "src/shared/entry.js";
  const root = fixture({
    [background]: 'import "../shared/b.js"; export type T = string;',
    [shared]: 'import type { T } from "./types"; export type U = T;',
    [types]: 'export type { T } from "../background/a.js";',
    [inline]: 'export type U = import("../background/a.js").T;',
    [runtime]: 'import "./entry.js";',
    "src/shared/entry.d.ts": 'export {};',
    [js]: 'import "./runtime.js";',
  });
  const graph = await dependencyGraph(root, ["tsconfig.json"]);
  expect(graph.get(shared)).toEqual([types]);
  expect(graph.get(runtime)).toEqual(["src/shared/entry.d.ts", js]);
  expect(violations(graph)).toEqual([
    `${types} -> ${background}`,
    `${background} -> ${shared} -> ${types} -> ${background}`,
    `${js} -> ${runtime} -> ${js}`,
    `${inline} -> ${background}`,
  ]);

  writeFileSync(join(root, shared), 'export const modules = import.meta.glob("../background/*.ts", { eager: true });');
  await expect(dependencyGraph(root, ["tsconfig.json"])).rejects.toThrow(`${shared}: use explicit imports`);
});

it("accepts same-layer side-effect scripts and still requires erased types to resolve", async () => {
  const entry = "src/shared/entry.ts";
  const root = fixture({
    [entry]: 'import "./instrument.js"; import "./startup.ts";',
    "src/shared/instrument.js": 'console.log("instrument");',
    "src/shared/startup.ts": 'console.log("startup");',
  });
  const graph = await dependencyGraph(root, ["tsconfig.json"]);
  expect(graph.get(entry)).toEqual(["src/shared/instrument.js", "src/shared/startup.ts"]);
  expect(violations(graph)).toEqual([]);

  writeFileSync(join(root, entry), 'export type Missing = import("./missing").T;');
  await expect(dependencyGraph(root, ["tsconfig.json"])).rejects.toThrow("type dependency: ./missing");
});
