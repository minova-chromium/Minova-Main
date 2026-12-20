import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const output = resolve(root, "pages-dist");
const client = resolve(root, "dist", "client");
const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("export", `${Date.now()}`);

const { default: worker } = await import(workerUrl.href);
const response = await worker.fetch(
  new Request("http://localhost/", {
    headers: { accept: "text/html" },
  }),
  {
    ASSETS: {
      fetch: async () => new Response("Not found", { status: 404 }),
    },
  },
  {
    waitUntil() {},
    passThroughOnException() {},
  },
);

if (!response.ok) {
  throw new Error(`Static export failed with status ${response.status}`);
}

let html = await response.text();

// Remove only framework hydration scripts. Keep Minova's small release-aware
// ecosystem script so download links can follow new GitHub releases.
html = html
  .replace(/<script\b(?=[^>]*src=["'][^"']*_next\/)[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, "")
  .replace(/((?:href|src)=["'])\/(?!\/)/g, "$1./")
  .replace(/<html([^>]*)>/i, '<html$1 data-host="github-pages">');

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(client, output, { recursive: true });
await writeFile(resolve(output, "index.html"), html, "utf8");
await writeFile(resolve(output, "404.html"), html, "utf8");
await writeFile(resolve(output, ".nojekyll"), "", "utf8");

const exported = await readFile(resolve(output, "index.html"), "utf8");
const brandGuide = await readFile(resolve(output, "brand-kit", "minova-brand-guide.html"), "utf8");
const brandIndex = await readFile(resolve(output, "brand-kit", "index.html"), "utf8");
const brandPage = await readFile(resolve(output, "brand.html"), "utf8");
if (
  !exported.includes("Minova Chromium") ||
  !exported.includes("https://game.project-minova.com/") ||
  !exported.includes("cloud.project-minova.com") || !exported.includes("MauGainZ") ||
  !exported.includes("application/ld+json") ||
  !exported.includes("./ecosystem.js") ||
  !exported.includes("./brand.html") ||
  !brandGuide.includes("One system. Different experiences.") ||
  !brandIndex.includes("One system. Different experiences.") ||
  brandIndex.includes("http-equiv=\"refresh\"") ||
  !brandPage.includes("One system. Different experiences.") ||
  brandPage.includes("http-equiv=\"refresh\"")
) {
  throw new Error("Static export validation failed");
}

console.log("GitHub Pages export ready in pages-dist");
