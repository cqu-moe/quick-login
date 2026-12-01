import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import workerd from "workerd";

export function checkPackagedTelemetry(root, files, entry, telemetryEnabled) {
  const directory = mkdtempSync(join(tmpdir(), "quicklogin-package-"));
  try {
    const modules = [];
    function addModule(name, source) {
      const file = `module-${modules.length}.mjs`;
      writeFileSync(join(directory, file), source);
      modules.push(`(name = ${JSON.stringify(name)}, esModule = embed "${file}")`);
    }
    addModule("probe.mjs", readFileSync(new URL("./packaged-telemetry-worker.mjs", import.meta.url)));
    const fake = readFileSync(new URL("../src/test/chrome-fake.ts", import.meta.url), "utf8");
    addModule("chrome-fake.mjs", stripTypeScriptTypes(fake));
    for (const name of files.filter(name => /\.[cm]?js$/.test(name))) {
      addModule("dist/" + name.split(sep).join("/"), readFileSync(new URL(name, root)));
    }
    const schema = join(directory, "probe.capnp");
    writeFileSync(schema, `using Workerd = import "/workerd/workerd.capnp";
      const config :Workerd.Config = (services = [
        (name = "extension", worker = (compatibilityDate = "2025-06-01", globalOutbound = "offline",
          bindings = [(name = "ENTRY", text = ${JSON.stringify(entry)}),
                      (name = "TELEMETRY_ENABLED", text = ${JSON.stringify(String(telemetryEnabled))})],
          modules = [${modules.join(", ")}])),
        (name = "offline", network = (allow = []))
      ]);`);
    execFileSync(workerd.default, ["test", schema], { encoding: "utf8", stdio: "pipe", timeout: 15_000 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
