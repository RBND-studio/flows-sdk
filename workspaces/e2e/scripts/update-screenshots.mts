import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCREENSHOTS_DIRECTORY = fileURLToPath(new URL("../tests/screenshots/", import.meta.url));

const run = (command: string, ...args: string[]): string =>
  execFileSync(command, args, { encoding: "utf8" }).trim();

const commit = run("git", "rev-parse", "HEAD");
const LIST_RUNS = ["run", "list", "--workflow", "code-checks.yml", "--limit", "1"];
const runs = JSON.parse(
  run("gh", ...LIST_RUNS, "--commit", commit, "--json", "databaseId,status"),
) as { databaseId: number; status: string }[];
if (runs[0]?.status !== "completed")
  throw new Error(`CI has no finished run for ${commit}. Push the commit and wait for its checks.`);

const directory = mkdtempSync(join(tmpdir(), "flows-screenshots-"));
try {
  const id = String(runs[0].databaseId);
  run("gh", "run", "download", id, "--name", "playwright-chromium", "--dir", directory);
  // Playwright saves the new picture of every screenshot that is missing or different. A different one
  // is retried, and only a picture that the retry took again is a change and not a flaky test.
  const pictures = globSync("**/components-screenshots-*/*-actual.png", { cwd: directory }).filter(
    (picture) =>
      /-retry\d+$/.test(dirname(picture)) ||
      !existsSync(join(directory, picture.replace(/-actual\.png$/, "-expected.png"))),
  );
  mkdirSync(SCREENSHOTS_DIRECTORY, { recursive: true });
  for (const picture of pictures) {
    const name = basename(picture).replace(/-actual\.png$/, ".png");
    copyFileSync(join(directory, picture), join(SCREENSHOTS_DIRECTORY, name));
    console.log(`Updated ${name}`);
  }
  if (!pictures.length) console.log("CI found no changed screenshots");
} finally {
  rmSync(directory, { recursive: true });
}
