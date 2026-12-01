// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { API } from "typescript/unstable/sync";
import { normalizePath, parseSync, Visitor } from "vite";
import manifest from "../../public/manifest.json";
import { compilerDependencies } from "./typescript-dependencies";
import { viteDependencies } from "./vite-dependencies";
import { expect, it, onTestFinished } from "vitest";

const sourceFile = /\.[cm]?[jt]sx?$/;
const declarationFile = /\.d\.[cm]?ts$/;

function productionFiles(root: string, directory: string): string[] {
  return readdirSync(join(root, directory), { recursive: true, encoding: "utf8" })
    .map(name => posix.join(directory, name.split(sep).join("/")))
    .filter(file => sourceFile.test(file) &&
      !file.includes(".test.") && !file.startsWith("src/test/"));
}

function checkExplicitImports(file: string, source: string): void {
  const parsed = parseSync(file, source);
  expect(parsed.errors, file).toEqual([]);
  new Visitor({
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
    },
  }).visit(parsed.program);
}

async function dependencyGraph(root: string, projectDir = "."): Promise<Map<string, string[]>> {
  const projectRoot = join(root, projectDir);
  const configFile = join(projectRoot, "tsconfig.json");
  const files = new Set(productionFiles(root, posix.join(projectDir, "src")));
  const runtime = viteDependencies(projectRoot, (page, source) => {
    checkExplicitImports(normalizePath(relative(root, page)), source);
  });
  await runtime.scan([...files].filter(file => !declarationFile.test(file)).map(file => join(root, file)));
  for (const id of runtime.imports.keys()) {
    if (id.endsWith(".html")) files.add(normalizePath(relative(root, id)));
  }
  const compiler = new API({ cwd: root });
  const graph = new Map<string, string[]>();
  try {
    const snapshot = compiler.updateSnapshot({ openProjects: [configFile] });
    const project = snapshot.getProject(configFile);
    if (!project) throw new Error(`Cannot open ${configFile}`);
    const compilerTargets = compilerDependencies(project, root);
    // Iterating a Set visits newly discovered modules once, including helpers outside src.
    for (const file of files) {
      const importer = normalizePath(join(root, file));
      const targets: string[] = [];
      if (sourceFile.test(file)) {
        // A type-only reference can lead to source the first build did not load.
        if (!declarationFile.test(file) && !runtime.imports.has(importer)) await runtime.scan([importer]);
        checkExplicitImports(file, readFileSync(importer, "utf8"));
        targets.push(...compilerTargets(file, runtime.requests.get(importer)));
      }
      targets.push(...(runtime.imports.get(importer) ?? []));
      const dependencies = new Set(targets.map(target => relative(root, target).split(sep).join("/")));
      graph.set(file, [...dependencies]);
      for (const dependency of dependencies) {
        if (allowedDependency(file, dependency) && !dependency.includes("?") && sourceFile.test(dependency)) files.add(dependency);
      }
    }
    return graph;
  } finally {
    compiler.close();
  }
}

function owner(file: string): string | undefined {
  if (file === manifest.action.default_popup) return "popup";
  if (file.startsWith("public/")) return "shared"; // Extension public assets can be used by every entry.
  if (file.startsWith("website/")) return "website";
  if (file.startsWith("src/")) return file.split("/")[1];
}

function allowedDependency(from: string, to: string): boolean {
  const target = owner(to);
  return target !== undefined && (target === "shared" || target === owner(from));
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
      if (!allowedDependency(file, target)) result.push(`${file} -> ${target}`);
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

it("includes static imports, re-exports and lazy modules in the browser graph", async () => {
  const entry = "src/shared/entry.js";
  const root = fixture({
    [entry]: 'import "./a"; export * from "./b"; export const load = () => import("./c");',
    "src/shared/a.ts": "export {};",
    "src/shared/b.ts": "export const b = 1;",
    "src/shared/c.ts": "export const c = 2;",
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(entry)?.sort()).toEqual(["src/shared/a.ts", "src/shared/b.ts", "src/shared/c.ts"]);
});

it.each([
  { project: ".", page: "popup.html", local: "src/popup/main.js", forbidden: "src/background/job.ts" },
  { project: "website", page: "website/index.html", local: "website/src/main.js", forbidden: "src/background/job.ts" },
])("checks external and inline module scripts in $page", async ({ project, page, local, forbidden }) => {
  const root = fixture({
    [posix.join(project, "vite.config.mjs")]: `export default {
      build: { rolldownOptions: { input: { page: import.meta.dirname + "/${posix.basename(page)}" } } }
    };`,
    [posix.join(project, "tsconfig.json")]: JSON.stringify({ extends: join(process.cwd(), "tsconfig.json"), include: ["src"] }),
    [page]: '<script type="module" src="/' + posix.relative(project, local) + '"></script>',
    [local]: 'console.log("local");',
    [forbidden]: 'console.log("background");',
  });
  const allowed = await dependencyGraph(root, project);
  expect(allowed.get(page)).toEqual([local]);
  expect(violations(allowed)).toEqual([]);

  const path = "./" + posix.relative(posix.dirname(page), forbidden);
  for (const script of [
    `<script type="module" src="${path}"></script>`,
    `<script type="module">import "${path}";</script>`,
  ]) {
    writeFileSync(join(root, page), script);
    expect(violations(await dependencyGraph(root, project))).toEqual([`${page} -> ${forbidden}`]);
  }
});

it.each([
  { source: 'import(document.body.dataset.module)', error: ' dynamic import: document.body.dataset.module' },
  { source: 'console.log(import.meta.glob("/src/*.js"))', error: ": use explicit imports" },
])("applies the same explicit-import rule to external and inline modules: $error", async ({ source, error }) => {
  const page = "website/index.html", script = "website/src/main.js";
  const root = fixture({
    "website/vite.config.mjs": 'export default { build: { rolldownOptions: { input: { page: import.meta.dirname + "/index.html" } } } };',
    "website/tsconfig.json": JSON.stringify({ extends: "../tsconfig.json", include: ["src"] }),
    [page]: '<script type="module" src="/src/main.js"></script>',
    [script]: source,
  });
  await expect(dependencyGraph(root, "website")).rejects.toThrow(script + error);
  writeFileSync(join(root, script), "export {};");
  writeFileSync(join(root, page), `<script type="module">${source}</script>`);
  await expect(dependencyGraph(root, "website")).rejects.toThrow(page + error);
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
  expect(graph.get(entry)?.toSorted()).toEqual(["src/shared/instrument.js", "src/shared/startup.ts"]);
  expect(violations(graph)).toEqual([]);

  writeFileSync(join(root, entry), 'export type Missing = import("./missing").T;');
  await expect(dependencyGraph(root)).rejects.toThrow("type dependency: ./missing");
});

it("checks type aliases by their resolved source, including same-layer aliases and third-party types", async () => {
  const entry = "src/shared/view.ts", model = "src/background/model.ts", local = "src/shared/local.ts";
  const ambient = "src/background/extra.d.ts";
  const root = fixture({
    "tsconfig.json": JSON.stringify({
      extends: join(process.cwd(), "tsconfig.json"), include: ["src"],
      compilerOptions: { paths: { "@models/*": ["./src/background/*"], "@local/*": ["./src/shared/*"] } },
    }),
    [entry]: [
      'export type { Model } from "@models/model";', 'export type { Local } from "@local/local";',
      'export type { Extra } from "extra-model";', 'export type { Plugin } from "vite";',
    ].join("\n"),
    [model]: "export type Model = string;",
    [local]: "export type Local = number;",
    [ambient]: 'declare module "extra-model" { export type Extra = number }',
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(entry)?.toSorted()).toEqual([ambient, model, local]);
  expect(violations(graph).sort()).toEqual([`${entry} -> ${ambient}`, `${entry} -> ${model}`]);
});

it.each(["path", "types"])("includes triple-slash %s references in boundary and cycle checks", async directive => {
  const entry = "src/shared/view.d.ts", model = "src/background/model.d.ts";
  const root = fixture({
    [entry]: `/// <reference ${directive}="../background/model" />\n/// <reference types="vite/client" />\ninterface View extends Model {}`,
    [model]: '/// <reference path="../shared/view" />\ninterface Model { value: number }',
    "src/shared/main.ts": 'export const status = "ready";',
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(entry)).toEqual([model]);
  expect(violations(graph)).toEqual([
    `${entry} -> ${model}`,
    `${model} -> ${entry} -> ${model}`,
  ]);
  writeFileSync(join(root, entry), `/// <reference ${directive}="./missing.d.ts" />`);
  await expect(dependencyGraph(root)).rejects.toThrow(`${entry} ${directive} reference: ./missing.d.ts`);
});

it("keeps distinct targets for path and types directives with the same name", async () => {
  const entry = "src/shared/view.d.ts", nearby = "src/shared/model.d.ts";
  const typePackage = "src/background/types/model/index.d.ts";
  const root = fixture({
    "tsconfig.json": JSON.stringify({
      compilerOptions: { typeRoots: ["./src/background/types"], types: [] }, include: ["src"],
    }),
    [entry]: '/// <reference path="model" />\n/// <reference types="model" />',
    [nearby]: "interface LocalModel {}",
    [typePackage]: "interface BackgroundModel {}",
    "src/shared/main.ts": "export {};",
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(entry)?.toSorted()).toEqual([typePackage, nearby]);
  expect(violations(graph)).toEqual([`${entry} -> ${typePackage}`]);
});

it("resolves side-effect imports of declaration scripts without a module symbol", async () => {
  const entry = "src/shared/view.d.ts", globals = "src/background/globals.d.ts";
  const root = fixture({
    "tsconfig.json": JSON.stringify({
      extends: join(process.cwd(), "tsconfig.json"), include: ["src"],
      compilerOptions: { paths: { "@globals": ["./src/background/globals.d.ts"] } },
    }),
    [entry]: 'import "vite/client"; import "@globals"; export type View = AppGlobals;',
    [globals]: 'interface AppGlobals { value: number }',
    "src/shared/main.ts": "export {};",
  });
  expect(violations(await dependencyGraph(root))).toEqual([`${entry} -> ${globals}`]);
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

it("checks the same boundary for native and imported workers", async () => {
  const entry = "src/shared/entry.ts", worker = "src/background/job.ts";
  const root = fixture({ [entry]: "", [worker]: 'console.log("background worker");' });
  for (const source of [
    'import Job from "../background/job.ts?worker"; new Job();',
    'new Worker(new URL("../background/job.ts", import.meta.url), { type: "module" });',
    'new SharedWorker(new URL("../background/job.ts", import.meta.url), { type: "module" });',
  ]) {
    writeFileSync(join(root, entry), source);
    expect(violations(await dependencyGraph(root)), source).toEqual([`${entry} -> ${worker}`]);
  }
});

it("accepts website public asset URLs and rejects missing assets", async () => {
  const entry = "website/src/main.ts";
  const root = fixture({
    "website/tsconfig.json": JSON.stringify({ extends: join(process.cwd(), "website/tsconfig.json"), include: ["src"] }),
    "website/public/brand/logo.svg": "<svg/>",
    [entry]: 'import url from "/brand/logo.svg?url"; document.body.dataset.logo = url;',
  });
  const graph = await dependencyGraph(root, "website");
  expect(graph.get(entry)).toEqual(["website/public/brand/logo.svg?url"]);
  expect(violations(graph)).toEqual([]);
  rmSync(join(root, "website/public/brand/logo.svg"));
  await expect(dependencyGraph(root, "website")).rejects.toThrow(/brand\/logo\.svg/);
});

it("checks runtime imports in helpers reached only through a type", async () => {
  const root = fixture({
    "website/tsconfig.json": JSON.stringify({ extends: "../tsconfig.json", include: ["src"] }),
    "website/src/main.ts": 'export type { Model } from "../helper";',
    "website/helper.ts": 'import "./side.js"; export type Model = string;',
    "website/side.js": 'console.log("side effect");',
  });
  const graph = await dependencyGraph(root, "website");
  expect(graph.get("website/helper.ts")).toEqual(["website/side.js"]);
  expect(violations(graph)).toEqual([]);
});

it.each([
  { from: "shared", to: "background", expectedViolations: ["src/shared/augment.ts -> src/background/model.ts"] },
  { from: "background", to: "shared", expectedViolations: [] },
])("attributes a $from augmentation of $to to its declaring file", async ({ from, to, expectedViolations }) => {
  const augmenter = `src/${from}/augment.ts`, target = `src/${to}/model.ts`, consumer = `src/${to}/consumer.ts`;
  const root = fixture({
    [target]: "export interface Model { value: string }",
    [augmenter]: `declare module "../${to}/model.js" { interface Model { extra: string } }\nexport {};`,
    [consumer]: 'import type { Model } from "./model"; export type View = Model;',
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(augmenter)).toEqual([target]);
  expect(graph.get(consumer)).toEqual([target]);
  expect(violations(graph)).toEqual(expectedViolations);
});

it("keeps ambient declarations, aliases and import guards without spurious augmentation edges", async () => {
  const augmentation = "src/background/augment.ts", model = "src/shared/model.ts";
  const ambient = "src/shared/extra.d.ts", consumer = "src/shared/view.ts", dangling = "src/background/dangling.d.ts";
  const root = fixture({
    "tsconfig.json": JSON.stringify({
      extends: join(process.cwd(), "tsconfig.json"), include: ["src"],
      compilerOptions: { paths: { "@model": ["./src/shared/model.ts"] } },
    }),
    [model]: "export interface Model { value: number }",
    [augmentation]: 'declare module "@model" { interface Model { extra: string } }\nexport {};',
    [ambient]: 'declare module "extra-model" { export interface Extra { value: number } }',
    [dangling]: 'declare module "./absent" { interface Absent { value: number } }\nexport {};',
    [consumer]: 'import type { Model } from "@model"; import type { Extra } from "extra-model"; export type View = Model & Extra;',
  });
  const graph = await dependencyGraph(root);
  expect(graph.get(augmentation)).toEqual([model]);
  expect(graph.get(dangling)).toEqual([]);
  expect(graph.get(consumer)?.toSorted()).toEqual([ambient, model].toSorted());
  expect(violations(graph)).toEqual([]);

  writeFileSync(join(root, consumer), 'import type { Missing } from "./absent"; export type View = Missing;');
  await expect(dependencyGraph(root)).rejects.toThrow(`${consumer} type dependency: ./absent`);
});
