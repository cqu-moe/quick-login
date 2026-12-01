import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { build, normalizePath, type Plugin } from "vite";

function runtimeTarget(id: string): string {
  const [resource] = id.split("#", 1);
  const [path, suffix] = resource.split("?", 2);
  if (!suffix) return path;
  const query = new URLSearchParams(suffix);
  // A raw file or asset URL is a leaf. Workers still execute the referenced module.
  if (query.has("raw") || (query.has("url") && !query.has("worker") && !query.has("sharedworker"))) return id;
  return path;
}

export function viteDependencies(projectRoot: string) {
  const imports = new Map<string, Set<string>>();
  const requests = new Map<string, Set<string>>();
  const workers = new Map<string, string>();

  function add(map: Map<string, Set<string>>, from: string, to: string) {
    let edges = map.get(from);
    if (!edges) {
      edges = new Set();
      map.set(from, edges);
    }
    edges.add(to);
  }

  function collect(worker: boolean): Plugin {
    let publicDir: string;
    return {
      name: "architecture-dependencies",
      enforce: "pre",
      configResolved(config) { publicDir = config.publicDir; },
      resolveId(request, importer) {
        if (importer && !importer.includes("/node_modules/")) add(requests, importer, request);
        return null;
      },
      buildEnd() {
        for (const id of this.getModuleIds()) {
          if (!isAbsolute(id) || id.includes("/node_modules/")) continue;
          if (!imports.has(id)) imports.set(id, new Set());
          const info = this.getModuleInfo(id)!;
          for (const target of [...info.importedIds, ...info.dynamicallyImportedIds]) {
            if (!isAbsolute(target) || target.includes("/node_modules/")) continue;
            // Vite uses root-relative URL IDs for assets served from publicDir.
            const publicFile = join(publicDir, target.split(/[?#]/, 1)[0]);
            const isPublic = publicDir && !target.startsWith(normalizePath(projectRoot) + "/") && existsSync(publicFile);
            add(imports, id, isPublic ? join(publicDir, target) : runtimeTarget(target));
          }
        }
      },
      // Vite emits worker entries as assets in the parent build. Join the two hooks by filename.
      generateBundle(_, bundle) {
        if (!worker) return;
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === "chunk" && chunk.isEntry && chunk.facadeModuleId) workers.set(chunk.fileName, chunk.facadeModuleId);
        }
      },
      resolveFileUrl({ moduleId, fileName }) {
        const entry = workers.get(fileName);
        if (entry) add(imports, moduleId, entry);
        return null;
      },
    };
  }

  async function scan(inputs: string[]) {
    if (!inputs.length) return;
    const input = Object.fromEntries(inputs.map((file, index) => [`architecture-${index}`, file]));
    await build({
      root: projectRoot,
      logLevel: "silent",
      plugins: [collect(false)],
      worker: { plugins: () => [collect(true)], rolldownOptions: { treeshake: false } },
      build: {
        write: false, minify: false, copyPublicDir: false,
        rolldownOptions: { input, treeshake: false },
      },
    });
  }
  return { imports, requests, scan };
}
