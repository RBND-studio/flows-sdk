import { defineConfig, type Options } from "tsup";

export default defineConfig((options) => {
  const isDevelopment = options.env?.NODE_ENV === "development";

  const base: Options = {
    platform: "browser",
    loader: {
      ".css": "text",
    },

    // Enable watching of external files
    watch: isDevelopment
      ? [
          "src/**/*",
          "../styles/src/**/*", // Watch CSS files in styles workspace
          "../shared/src/**/*", // Also watch shared files
        ]
      : undefined,
  };

  return [
    {
      ...base,
      entry: ["src/index.ts", "src/sanitize.ts"],
      format: ["cjs", "esm"],
      // Both entries share code, so the cjs build needs chunks too, not only the esm one
      splitting: true,
      dts: {
        compilerOptions: {
          paths: {
            "@flows/shared": ["../shared/src/index.ts"],
          },
        },
      },
    },
    {
      ...base,
      // One `flows_js` global for CDN users, `@flows/js/sanitize` included
      entry: { index: "src/cdn.ts" },
      format: ["iife"],
      globalName: "flows_js",
      minify: true,
    },
  ];
});
