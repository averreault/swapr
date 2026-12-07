import { fileURLToPath } from "node:url";

/**
 * STATIC_EXPORT=1 builds a self-contained static site in out/ (no API routes,
 * so data stays in the browser): one page, hash routing, relative asset paths.
 * See scripts/build-static.mjs.
 */
const staticExport = process.env.STATIC_EXPORT === "1";
const shim = (f) => fileURLToPath(new URL(`./lib/static/${f}`, import.meta.url));

/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ["@qzips/core", "@qzips/category-fragrance", "@qzips/category-wine"],
  ...(staticExport && {
    output: "export",
    images: { unoptimized: true },
    env: { NEXT_PUBLIC_STATIC_EXPORT: "1" },
    webpack(config) {
      config.resolve.alias = {
        ...config.resolve.alias,
        "next/link$": shim("link.tsx"),
        "next/navigation$": shim("navigation.ts"),
      };
      return config;
    },
  }),
};
