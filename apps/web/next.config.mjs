import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ["@qzips/core", "@qzips/category-fragrance", "@qzips/category-wine"],
  // "@/lib/..." imports. tsconfig.json says the same, but hosts that install
  // only this app (Vercel with Root Directory = apps/web) may not read it.
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, "@": here };
    return config;
  },
};
