// Lets a Node script use the site's own code from lib/ as it is (the map geometry in lib/geo.js): "@/lib/x" and "./x"
// without an extension as in Next.js, .json without an import attribute. Registered by ingest/lib/corridors.mjs.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url), LIB = new URL("lib/", ROOT).href;
export async function resolve(spec, ctx, next) {
  const own = ctx.parentURL?.startsWith(LIB);
  if (spec.startsWith("@/") || (own && spec.startsWith("."))) {
    const url = spec.startsWith("@/") ? new URL(spec.slice(2), ROOT) : new URL(spec, ctx.parentURL);
    if (!/\.(js|json)$/.test(url.pathname)) url.pathname += ".js";
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (!url.startsWith(LIB)) return next(url, ctx);
  const src = await readFile(fileURLToPath(url), "utf8");
  return { format: "module", source: url.endsWith(".json") ? `export default ${src}` : src, shortCircuit: true };
}
