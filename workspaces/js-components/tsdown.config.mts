import { defineConfig } from "tsdown";
import { base } from "../../tsdown.base.mts";

export default defineConfig({
  ...base,
  entry: [
    "src/index.ts",
    "src/components.ts",
    "src/tour-components.ts",
    "src/survey-components.ts",
  ],
  css: { fileName: "index.css" },
});
