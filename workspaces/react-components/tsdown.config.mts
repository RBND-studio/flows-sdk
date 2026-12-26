import { defineConfig } from "tsdown";
import { base } from "../../tsdown.base.mts";

export default defineConfig({
  ...base,
  entry: ["src/index.ts", "src/tour.ts", "src/survey.ts"],
  banner: { js: '"use client";' },
  css: { fileName: "index.css" },
});
