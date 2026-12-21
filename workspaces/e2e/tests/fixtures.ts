import { expect, test as base } from "@playwright/test";

// The test app is served with a CSP that blocks inline styles (vite.config.mts) and logs every
// violation (pages/report-csp-violations.ts). Tests that render inline styles on purpose turn the CSP
// off with `test.use({ bypassCSP: true })`.
export const test = base.extend<{ failOnCspViolation: void }>({
  failOnCspViolation: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on("console", (message) => {
        if (message.text().startsWith("CSP violation")) violations.push(message.text());
      });
      await use();
      expect(violations, "Content Security Policy violations").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
