/**
 * Builds the web app as a self-contained static site in apps/web/out, for
 * hosting anywhere (no server, no API routes: data is kept in the browser and
 * photo checks fall back to entering things by hand).
 *
 *   npm run build:static
 *
 * Asset paths are rewritten to be relative, so the site works from any folder.
 */
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const web = new URL("../apps/web/", import.meta.url).pathname;
const api = join(web, "app/api");
const parked = join(web, ".api-parked");
const out = join(web, "out");

rmSync(out, { recursive: true, force: true });
renameSync(api, parked);
try {
  execSync("npx next build", { cwd: web, stdio: "inherit", env: { ...process.env, STATIC_EXPORT: "1" } });
} finally {
  renameSync(parked, api);
}

// Only the one page is needed; Next also writes per-route payloads and a 404.
for (const f of readdirSync(out)) if (f !== "index.html" && f !== "_next") rmSync(join(out, f), { recursive: true, force: true });

// Artifact hosts reserve names starting with "_": serve Next's files from assets/.
renameSync(join(out, "_next"), join(out, "assets"));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
for (const file of walk(out)) {
  let s;
  if (file.endsWith(".html")) {
    s = readFileSync(file, "utf8").replaceAll('"/_next/', '"./assets/').replaceAll('\\"/_next/', '\\"./assets/');
    // A short description for search on hosts that read it (claude.ai artifacts).
    s = s.replace("</title>", '</title><meta name="claude:search" content="A marketplace demo for swapping partly used fragrance bottles and sealed wine. Browse recommended bottles, like trades, manage your shelf or cellar, compare tastes and negotiate trades. Switch between scent swapr and wine swapr from the logo. Data is saved in your browser."/>');
  } else if (file.endsWith(".css")) {
    s = readFileSync(file, "utf8").replaceAll("url(/_next/static/", "url(../");
  } else if (/webpack-[^/]*\.js$/.test(file)) {
    // Chunks load from wherever this runtime script was loaded from.
    const before = readFileSync(file, "utf8");
    s = before.replace(/\.p="\/_next\/"/, '.p=(document.currentScript&&document.currentScript.src||location.href).replace(/assets\\/.*$/,"")+"assets/"');
    if (s === before) throw new Error("webpack public path not found in " + file);
  } else continue;
  writeFileSync(file, s);
}
// Pages-router leftovers the app router never loads (and "_" names can't be hosted).
for (const f of walk(out)) if (/\/_/.test(f.slice(out.length)) || f.includes("/chunks/pages/")) rmSync(f);
const left = walk(out).filter((f) => /\.(html|css|js)$/.test(f) && /["(]\/_next\//.test(readFileSync(f, "utf8")));
if (left.length) console.warn("Absolute /_next/ paths left in:", left);
console.log("Static site ready in", out);
