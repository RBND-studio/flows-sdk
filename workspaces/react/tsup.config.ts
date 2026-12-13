import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineConfig } from "tsup";

const USE_CLIENT = '"use client"';

// tsup's cjs splitting puts its interop code above the banner, where "use client" is no longer a
// directive. Move it back to the top of every cjs file.
const moveUseClientToTop = async (): Promise<void> => {
  const dir = "dist";
  for (const file of await readdir(dir)) {
    if (!file.endsWith(".js")) continue;
    const path = join(dir, file);
    const code = await readFile(path, "utf8");
    await writeFile(path, `${USE_CLIENT};\n${code.replace(USE_CLIENT, "")}`);
  }
};

export default defineConfig((options) => {
  const isDevelopment = options.env?.NODE_ENV === "development";

  return {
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
    loader: {
      ".css": "text",
    },
    platform: "browser",
    banner: {
      js: USE_CLIENT,
    },
    onSuccess: moveUseClientToTop,
    // Enable watching of external files
    watch: isDevelopment
      ? [
          "src/**/*",
          "../styles/src/**/*", // Watch CSS files in styles workspace
          "../shared/src/**/*", // Also watch shared files
        ]
      : undefined,
  };
});
