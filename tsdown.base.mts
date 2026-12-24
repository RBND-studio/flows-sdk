import type { UserConfig } from "tsdown";

/** The build options that all published packages share. */
export const base = {
  format: ["cjs", "esm"],
  platform: "browser",
  // Without this, tsdown builds the cjs format for Node.js
  inputOptions: { platform: "browser" },
  target: "es2017",
  outputOptions: {
    // Pages that aren't served as UTF-8 garble other characters, such as the emojis of the survey ratings
    charset: "ascii",
    // Apps that compile to CommonJS rely on it for `import * as`
    esModule: true,
  },
  // By default a chunk keeps its name when its code changes, so caches could mix two versions
  hash: "content",
  // Fails on type errors, which would otherwise end up as `any` in the published types
  dts: { typecheck: true },
  deps: {
    // Types from npm packages stay imports. Our private packages are never published, so they can't
    dts: { neverBundle: true, alwaysBundle: [/^@flows\/(shared|styles)(\/|$)/] },
  },
  // Drops imports of npm packages that nothing uses. Without this, the types of js import `react`.
  // The JavaScript loses bare `import "package"` lines too, so don't rely on a package's side effects.
  treeshake: { moduleSideEffects: "no-external" },
} satisfies UserConfig;
