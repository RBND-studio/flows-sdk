import { defineConfig } from "tsdown";
import { base } from "../../tsdown.base.mts";

export default defineConfig({
  ...base,
  entry: ["src/index.ts", "src/sanitize.ts"],
  banner: { js: '"use client";' },
  css: false,
  loader: { ".css": "text" },
});
