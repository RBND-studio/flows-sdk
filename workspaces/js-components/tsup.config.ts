import { defineConfig, type Options } from "tsup";

export default defineConfig((options) => {
  const isDevelopment = options.env?.NODE_ENV === "development";

  const base: Options = {
    entry: [
      "src/index.ts",
      "src/components.ts",
      "src/tour-components.ts",
      "src/survey-components.ts",
    ],
    platform: "browser",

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
      format: ["cjs", "esm"],
      // dist/index.css comes from the iife build only, minified for the CDN
      loader: {
        ".css": "empty",
      },
      dts: {
        compilerOptions: {
          paths: {
            "@flows/shared": ["../shared/src/index.ts"],
          },
        },
      },
    },
    // Loaded from a CDN without a bundler
    {
      ...base,
      format: ["iife"],
      globalName: "flows_js_components",
      minify: true,
    },
  ];
});
