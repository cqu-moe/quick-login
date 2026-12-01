// Standalone Vite pages relative to website/. Header and footer are inlined partials.
export const pages = [
  "index.html",
  "popup-preview.html",
  "download/index.html",
  "faq/index.html",
  "privacy/index.html",
  "changelog/index.html",
  "404.html",
];

// Public path of an HTML entry under Wrangler's auto-trailing-slash handling.
export function pagePath(entry: string): string {
  return ("/" + entry).replace(/\/index\.html$/, "/").replace(/\.html$/, "");
}
