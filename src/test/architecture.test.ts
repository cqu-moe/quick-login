// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { API, type Project } from "typescript/unstable/sync";
import { SyntaxKind } from "typescript/unstable/ast";
import { isStringLiteral } from "typescript/unstable/ast/is";
import { BuildEnvironment, createIdResolver, parseSync, resolveConfig, transformWithOxc, Visitor } from "vite";
import { expect, it, onTestFinished } from "vitest";

const sourceFile = /\.[cm]?[jt]sx?$/;

function productionFiles(root: string, directory: string): string[] {
  return readdirSync(join(root, directory), { recursive: true, encoding: "utf8" })
    .map(name => posix.join(directory, name.split(sep).join("/")))
    .filter(file => sourceFile.test(file) &&
      !file.includes(".test.") && !file.startsWith("src/test/"));
}

function isLocalRequest(request: string): boolean {
  return request.startsWith(".") || (request.startsWith("/") && !request.startsWith("//"));
}

function runtimeTarget(id: string): string {
  const [resource] = id.split("#", 1);
  const [path, suffix] = resource.split("?", 2);
  if (!suffix) return path;
  const query = new URLSearchParams(suffix);
  // A raw file or asset URL is a leaf. Workers still execute the referenced module.
  if (query.has("raw") || (query.has("url") && !query.has("worker") && !query.has("sharedworker"))) return id;
  return path;
}

function runtimeImports(file: string, source: string): string[] {
  const parsed = parseSync(file, source);
  expect(parsed.errors, file).toEqual([]);
  const requests: string[] = [];
  const add = ({ source }: { source: { value: string } | null }) => {
    if (source && isLocalRequest(source.value)) requests.push(source.value);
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
function compilerTargets(project: Project, root: string, importer: string, runtimeRequests: string[]): string[] {
  const file = project.program.getSourceFile(join(root, importer));
  if (!file) {
    if (/\.[cm]?tsx?$/.test(importer)) {
      throw new Error(`${importer} is outside ${relative(root, project.configFileName)}; include it to check its type imports`);
    }
    return [];
  }
  const imports = file.imports.filter(isStringLiteral).filter(node => isLocalRequest(node.text));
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

async function dependencyGraph(root: string, projectDir = "."): Promise<Map<string, string[]>> {
  const projectRoot = join(root, projectDir);
  const configFile = join(projectRoot, "tsconfig.json");
  const config = await resolveConfig({ root: projectRoot, configFile: false, envDir: false }, "build");
  const resolveId = createIdResolver(config);
  const environment = new BuildEnvironment("client", config);
  const compiler = new API({ cwd: root });
  const graph = new Map<string, string[]>();
  try {
    const snapshot = compiler.updateSnapshot({ openProjects: [configFile] });
    const project = snapshot.getProject(configFile);
    if (!project) throw new Error(`Cannot open ${configFile}`);
    // Iterating a Set visits newly discovered modules once, including helpers outside src.
    const files = new Set(productionFiles(root, posix.join(projectDir, "src")));
    for (const file of files) {
      const importer = join(root, file);
      let requests: string[] = [];
      if (!/\.d\.[cm]?ts$/.test(file)) {
        const { code } = await transformWithOxc(readFileSync(importer, "utf8"), importer, { sourcemap: false });
        requests = runtimeImports(file, code);
      }
      const targets = compilerTargets(project, root, file, requests);
      for (const request of requests) {
        const target = await resolveId(environment, request, importer);
        if (!target) throw new Error(`Cannot resolve ${file} runtime import: ${request}`);
        targets.push(runtimeTarget(target));
      }
      const dependencies = new Set(targets.map(target => relative(root, target).split(sep).join("/")));
      graph.set(file, [...dependencies]);
      for (const dependency of dependencies) {
        if (owner(dependency) && !dependency.includes("?") && sourceFile.test(dependency)) files.add(dependency);
      }
    }
    return graph;
  } finally {
    compiler.close();
  }
}

function owner(file: string): string | undefined {
  if (file.startsWith("website/")) return "website";
  if (file.startsWith("src/")) return file.split("/")[1];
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

it.each([".", "website"])("keeps %s production imports within their runtime or shared code and free of cycles", async projectDir => {
  const graph = await dependencyGraph(process.cwd(), projectDir);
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
  const graph = await dependencyGraph(root);
  expect(graph.get(shared)).toEqual([types]);
  expect(graph.get(runtime)).toEqual(["src/shared/entry.d.ts", js]);
  expect(violations(graph)).toEqual([
    `${types} -> ${background}`,
    `${background} -> ${shared} -> ${types} -> ${background}`,
    `${js} -> ${runtime} -> ${js}`,
    `${inline} -> ${background}`,
  ]);

  writeFileSync(join(root, shared), 'export const modules = import.meta.glob("../background/*.ts", { eager: true });');
  await expect(dependencyGraph(root)).rejects.toThrow(`${shared}: use explicit imports`);
});

it("accepts same-layer side-effect scripts and still requires erased types to resolve", async () => {
  const entry = "src/shared/entry.ts";
  const root = fixture({
    [entry]: 'import "./instrument.js"; import "./startup.ts";',
    "src/shared/instrument.js": 'console.log("instrument");',
    "src/shared/startup.ts": 'console.log("startup");',
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(entry)).toEqual(["src/shared/instrument.js", "src/shared/startup.ts"]);
  expect(violations(graph)).toEqual([]);

  writeFileSync(join(root, entry), 'export type Missing = import("./missing").T;');
  await expect(dependencyGraph(root)).rejects.toThrow("type dependency: ./missing");
});

it("resolves local root URLs relative to each Vite project", async () => {
  const shared = "src/shared/load.ts", background = "src/background/worker.ts";
  const site = "website/src/load.ts", siteWorker = "website/src/background/worker.ts";
  const loadWorker = 'import Worker from "/src/background/worker.ts?worker"; export const start = () => new Worker();';
  const root = fixture({
    [shared]: loadWorker,
    [background]: 'console.log("extension worker");',
    [site]: loadWorker,
    [siteWorker]: 'console.log("website worker");',
    "src/vite-env.d.ts": '/// <reference types="vite/client" />',
    "website/tsconfig.json": JSON.stringify({ extends: join(process.cwd(), "website/tsconfig.json"), include: ["src"] }),
  });
  const extension = await dependencyGraph(root);
  const website = await dependencyGraph(root, "website");
  expect(extension.get(shared)).toEqual([background]);
  expect(website.get(site)).toEqual([siteWorker]);
  expect(violations(extension)).toEqual([`${shared} -> ${background}`]);
  expect(violations(website)).toEqual([]);
});

it("follows website helpers outside src to their dependencies", async () => {
  const entry = "website/src/main.ts", helper = "website/helper.ts", shared = "src/shared/facts.ts";
  const background = "src/background/marker.ts";
  const root = fixture({
    "website/tsconfig.json": JSON.stringify({ extends: "../tsconfig.json", include: ["src", "helper.ts"] }),
    [entry]: 'import "../helper";',
    [helper]: 'export * from "../src/shared/facts";',
    [shared]: 'export const value = 1;',
    [background]: 'export const marker = 2;',
  });
  const allowed = await dependencyGraph(root, "website");
  expect(allowed.get(helper)).toEqual([shared]);
  expect(violations(allowed)).toEqual([]);

  writeFileSync(join(root, helper), 'export * from "../src/background/marker";');
  const forbidden = await dependencyGraph(root, "website");
  expect(violations(forbidden)).toEqual([`${helper} -> ${background}`]);

  writeFileSync(join(root, entry), 'import url from "/helper.ts?worker&url"; new Worker(url);');
  expect(violations(await dependencyGraph(root, "website"))).toEqual([`${helper} -> ${background}`]);

  writeFileSync(join(root, entry), 'export { default as source } from "./main.ts?raw";');
  expect(violations(await dependencyGraph(root, "website"))).toEqual([]);
});

it("checks the type dependencies of a worker reached only through the website build", async () => {
  const worker = "website/outside.ts", background = "src/background/model.ts";
  const config = { extends: join(process.cwd(), "website/tsconfig.json"), include: ["src"] };
  const root = fixture({
    "website/tsconfig.json": JSON.stringify(config),
    "website/src/main.ts": 'import Worker from "../outside.ts?worker"; new Worker();',
    [worker]: 'import type { Model } from "../src/background/model"; console.log({} as Model);',
    [background]: 'export type Model = { value: string };',
  });
  await expect(dependencyGraph(root, "website")).rejects.toThrow("website/outside.ts is outside website/tsconfig.json");
  writeFileSync(join(root, "website/tsconfig.json"), JSON.stringify({ ...config, include: ["src", "outside.ts"] }));
  expect(violations(await dependencyGraph(root, "website"))).toEqual([`${worker} -> ${background}`]);
});
