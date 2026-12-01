import { existsSync, readdirSync } from "node:fs";
import type { Plugin } from "vite";

// Vite copies public/ verbatim. Keep executable entries in the module graph.
export const publicAssetsOnly: Plugin = {
  name: "public-assets-only",
  configResolved({ publicDir }) {
    if (!publicDir || !existsSync(publicDir)) return;
    const entry = readdirSync(publicDir, { recursive: true, encoding: "utf8" })
      .find(file => /\.(?:[cm]?js|html?)$/i.test(file));
    if (entry) throw new Error(`Move ${entry} out of public so Vite can build and check the entry`);
  },
};
