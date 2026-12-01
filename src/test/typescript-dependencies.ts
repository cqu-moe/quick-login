import { execFileSync } from "node:child_process";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Project } from "typescript/unstable/sync";
import { SyntaxKind, type Node, type SourceFile } from "typescript/unstable/ast";
import { isModuleDeclaration, isStringLiteral } from "typescript/unstable/ast/is";
import { normalizePath } from "vite";

// A `declare module "x"` inside an external module augments x. The augmentation
// belongs to the file declaring it, so it is a dependency of that file only.
function isModuleAugmentation(declaration: Node, source: SourceFile): boolean {
  return isModuleDeclaration(declaration) &&
    source.moduleAugmentations.some(name => name.pos === declaration.name.pos && name.end === declaration.name.end);
}

// TS7's checker exposes module symbols. For files included without a symbol,
// --explainFiles identifies the target selected by this same compiler and tsconfig.
function fileInclusions(root: string, config: string) {
  const tsc = fileURLToPath(new URL("./bin/tsc", import.meta.resolve("typescript/package.json")));
  const output = execFileSync(process.execPath, [
    tsc, "-p", config, "--listFilesOnly", "--explainFiles", "--locale", "en", "--pretty", "false",
  ], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });

  const byImporter = new Map<string, { reason: string; target: string }[]>();
  let target = "";
  for (const line of output.split(/\r?\n/)) {
    if (!line.startsWith(" ")) {
      target = resolve(root, line);
      continue;
    }
    const match = /^\s+((?:Imported|Referenced|Type library referenced) via .+) from file '(.+?)'(?: with packageId '.*')?$/.exec(line);
    if (!match) continue;
    const [, reason, from] = match;
    const importer = normalizePath(resolve(root, from));
    const entries = byImporter.get(importer) ?? [];
    entries.push({ reason, target });
    byImporter.set(importer, entries);
  }
  return byImporter;
}

export function compilerDependencies(project: Project, root: string) {
  let inclusions: ReturnType<typeof fileInclusions> | undefined;
  function includedFiles(importer: string, reason: string): string[] {
    inclusions ??= fileInclusions(root, project.configFileName);
    const entries = inclusions.get(normalizePath(importer)) ?? [];
    return entries.filter(entry => entry.reason === reason).map(entry => entry.target);
  }
  return (importer: string, runtimeRequests: ReadonlySet<string> | undefined): string[] => {
    const file = project.program.getSourceFile(join(root, importer));
    if (!file) {
      if (/\.[cm]?tsx?$/.test(importer)) {
        throw new Error(`${importer} is outside ${normalizePath(relative(root, project.configFileName))}; include it to check its type imports`);
      }
      return [];
    }
    const targets: string[] = [];
    for (const [directive, reason, references] of [
      ["path", "Referenced", file.referencedFiles],
      ["types", "Type library referenced", file.typeReferenceDirectives],
    ] as const) {
      for (const { fileName } of references) {
        const resolved = includedFiles(file.fileName, `${reason} via '${fileName}'`);
        if (!resolved.length) throw new Error(`Cannot resolve ${importer} ${directive} reference: ${fileName}`);
        targets.push(...resolved);
      }
    }
    const requests = [...file.imports, ...file.moduleAugmentations].filter(isStringLiteral);
    const symbols = project.checker.getSymbolAtLocation(requests);
    for (const [index, symbol] of symbols.entries()) {
      const request = requests[index];
      if (!symbol) {
        const resolved = includedFiles(file.fileName, `Imported via ${request.getText(file)}`);
        if (resolved.length) targets.push(...resolved);
        else if (!runtimeRequests?.has(request.text)) throw new Error(`Cannot resolve ${importer} type dependency: ${request.text}`);
        continue;
      }
      for (const handle of symbol.declarations) {
        const declaration = handle.resolve()!;
        const source = declaration.getSourceFile();
        // An augmentation is owned by the file declaring it, which gets its own
        // edge to the target. Ordinary importers do not depend on augmenters.
        if (isModuleAugmentation(declaration, source)) continue;
        // An ambient declaration in the importer itself adds no file dependency.
        if (source.fileName !== file.fileName || declaration.kind === SyntaxKind.SourceFile) targets.push(source.fileName);
      }
    }
    return targets.filter(target => !normalizePath(target).includes("/node_modules/"));
  };
}
