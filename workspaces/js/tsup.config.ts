import { defineConfig, type Options } from "tsup";

export default defineConfig((options) => {
  const isDevelopment = options.env?.NODE_ENV === "development";

  const base: Options = {
    entry: ["src/index.ts"],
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
      format: ["cjs", "esm"],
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
      format: ["iife"],
      globalName: "flows_js",
      minify: true,
    },
  ];
});
