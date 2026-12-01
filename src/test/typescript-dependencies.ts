import { execFileSync } from "node:child_process";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Project } from "typescript/unstable/sync";
import { SyntaxKind } from "typescript/unstable/ast";
import { isStringLiteral } from "typescript/unstable/ast/is";
import { normalizePath } from "vite";

// TS7's checker exposes module symbols. For files included without a symbol,
// --explainFiles identifies the target selected by this same compiler and tsconfig.
function fileInclusions(root: string, config: string) {
  const tsc = fileURLToPath(new URL("./bin/tsc", import.meta.resolve("typescript/package.json")));
  const output = execFileSync(process.execPath, [
    tsc, "-p", config, "--listFilesOnly", "--explainFiles", "--locale", "en", "--pretty", "false",
  ], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });

  const byImporter = new Map<string, Map<string, string>>();
  let target = "";
  for (const line of output.split(/\r?\n/)) {
    if (!line.startsWith(" ")) {
      target = resolve(root, line);
      continue;
    }
    const reason = /^\s+(?:Imported|Referenced) via (.+) from file '(.+?)'(?: with packageId '.*')?$/.exec(line);
    if (!reason) continue;
    const [, via, from] = reason;
    const importer = normalizePath(resolve(root, from));
    if (!byImporter.has(importer)) byImporter.set(importer, new Map());
    byImporter.get(importer)!.set(via, target);
  }
  return byImporter;
}

export function compilerDependencies(project: Project, root: string) {
  let inclusions: ReturnType<typeof fileInclusions> | undefined;
  function includedFile(importer: string, spelling: string): string | undefined {
    inclusions ??= fileInclusions(root, project.configFileName);
    return inclusions.get(normalizePath(importer))?.get(spelling);
  }
  return (importer: string, runtimeRequests: ReadonlySet<string> | undefined): string[] => {
    const file = project.program.getSourceFile(join(root, importer));
    if (!file) {
      if (/\.[cm]?tsx?$/.test(importer)) {
        throw new Error(`${importer} is outside ${normalizePath(relative(root, project.configFileName))}; include it to check its type imports`);
      }
      return [];
    }
    const targets = file.referencedFiles.map(({ fileName }) => {
      const target = includedFile(file.fileName, `'${fileName}'`);
      if (!target) throw new Error(`Cannot resolve ${importer} path reference: ${fileName}`);
      return target;
    });
    const imports = file.imports.filter(isStringLiteral);
    const symbols = project.checker.getSymbolAtLocation(imports);
    for (const [index, symbol] of symbols.entries()) {
      const request = imports[index];
      if (!symbol) {
        const target = includedFile(file.fileName, request.getText(file));
        if (target) targets.push(target);
        else if (!runtimeRequests?.has(request.text)) throw new Error(`Cannot resolve ${importer} type dependency: ${request.text}`);
        continue;
      }
      for (const declaration of symbol.declarations) {
        const source = declaration.resolve()!.getSourceFile();
        // An ambient declaration in the importer itself adds no file dependency.
        if (source.fileName !== file.fileName || declaration.kind === SyntaxKind.SourceFile) targets.push(source.fileName);
      }
    }
    return targets.filter(target => !normalizePath(target).includes("/node_modules/"));
  };
}
