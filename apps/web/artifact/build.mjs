/**
 * Builds the standalone artifact: dist/index.html + app.js + app.css.
 *   node apps/web/artifact/build.mjs
 */
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..");
const out = path.join(here, "dist");
mkdirSync(out, { recursive: true });

/** The few spots that assume a server-hosted page at "/". */
const artifactPatches = {
  name: "artifact-patches",
  setup(b) {
    b.onLoad({ filter: /lib[\\/]categories\.ts$/ }, (args) => {
      const src = readFileSync(args.path, "utf8");
      const from = 'window.location.assign("/");';
      if (!src.includes(from)) throw new Error("categories.ts changed: update artifact-patches");
      return { contents: src.replace(from, 'window.location.hash = ""; window.location.reload();'), loader: "ts" };
    });
  },
};

await build({
  entryPoints: { app: path.join(here, "main.tsx") },
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  outdir: out,
  jsx: "automatic",
  alias: {
    "@": web,
    "next/link": path.join(here, "shims/next-link.tsx"),
    "next/navigation": path.join(here, "shims/next-navigation.ts"),
  },
  define: { "process.env.NODE_ENV": '"production"' },
  logOverride: { "unsupported-directive": "silent" },
  plugins: [artifactPatches],
  legalComments: "none",
});

writeFileSync(
  path.join(out, "index.html"),
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>swapr</title>
<meta name="claude:search" content="swapr, a trading app for partly used fragrance bottles and sealed wine. Collectors scan a bottle to list it, discover bottles through a scent map and scorecards, like each other's bottles, and negotiate swaps with optional cash. Includes a team review queue for listings the photo scan couldn't verify. A peer-to-peer marketplace demo, like a dating app for bottle swaps.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap">
<style>:root{--font-inter:"Inter";--font-grotesk:"Space Grotesk"}</style>
<script>try{var c=localStorage.getItem("swapr:category");document.documentElement.dataset.category=["fragrance","wine"].indexOf(c)>=0?c:"fragrance"}catch(e){document.documentElement.dataset.category="fragrance"}</script>
<link rel="stylesheet" href="app.css">
</head>
<body>
<div id="root"><div class="boot" aria-busy="true"></div></div>
<script type="module" src="app.js"></script>
</body>
</html>
`,
);
console.log("built", out);
