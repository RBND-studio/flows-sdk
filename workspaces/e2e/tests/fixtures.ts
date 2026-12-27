import { expect, test as base } from "@playwright/test";
import { watchApi } from "./api-contract";

interface Fixtures {
  failOnCspViolation: void;
  /**
   * Accepts data that the API never sends, when that is what the test is about. `paths` are the paths
   * from the failure message. Everything else in the test is still checked, and a path without a
   * mismatch fails the test.
   */
  allowApiMismatch: (reason: string, paths: string[]) => void;
}

// Playwright adds this stylesheet for a moment when it takes a screenshot in WebKit
const SCREENSHOT_VIOLATION = 'CSP violation: style-src-elem blocked "body {}"';

export const test = base.extend<Fixtures>({
  // The test app is served with a CSP that blocks inline styles (vite.config.mts) and logs every
  // violation (pages/report-csp-violations.ts). Tests that render inline styles on purpose turn the
  // CSP off with `test.use({ bypassCSP: true })`.
  failOnCspViolation: [
    async ({ context }, use) => {
      const violations: string[] = [];
      context.on("console", (message) => {
        const text = message.text();
        if (text.startsWith("CSP violation") && text !== SCREENSHOT_VIOLATION)
          violations.push(text);
      });
      await use();
      expect(violations, "Content Security Policy violations").toEqual([]);
    },
    { auto: true },
  ],
  allowApiMismatch: [
    async ({ context }, use, testInfo) => {
      const mismatches = new Map<string, string>();
      watchApi(context, (source, found) => {
        for (const { path, message } of found)
          mismatches.set(`${source}: ${path} ${message}`, path);
      });

      // Keeps the requests of tests that don't mock these endpoints away from the real API. Mocks that
      // a test adds take precedence.
      await context.route("**/v2/sdk/{events,survey}", (route) => route.fulfill({ status: 201 }));
      await context.route("**/v2/sdk/workflows", (route) =>
        route.fulfill({ json: { workflows: [] } }),
      );

      const allowedPaths = new Set<string>();
      await use((reason, paths) => {
        for (const path of paths) allowedPaths.add(path);
        testInfo.annotations.push({ type: "API mismatch", description: reason });
      });

      const foundPaths = new Set(mismatches.values());
      const problems = [
        ...[...mismatches].filter(([, path]) => !allowedPaths.has(path)).map(([line]) => line),
        ...[...allowedPaths]
          .filter((path) => !foundPaths.has(path))
          .map((path) => `${path} matches the API, remove it from allowApiMismatch`),
      ];
      if (problems.length)
        throw new Error(
          [
            `"${testInfo.title}" doesn't match the API (tests/api-schema.json):`,
            ...problems.map((problem) => `  - ${problem}`),
          ].join("\n"),
        );
    },
    { auto: true },
  ],
});

export { expect };
