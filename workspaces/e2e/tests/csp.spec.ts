import type { Block } from "@flows/shared";
import { expect, test } from "@playwright/test";
import { randomUUID } from "crypto";
import { mockBlocksEndpoint } from "./utils";

// No 'unsafe-inline' or 'unsafe-eval': inline scripts, `<style>` elements and `style` attributes
// written as text are blocked, styles set through the CSSOM are allowed
const STRICT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://api.flows-cloud.com wss://api.flows-cloud.com",
].join("; ");

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
  await page.route(
    (url) => /^\/(js|react)\.html$/.test(url.pathname),
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "content-security-policy": STRICT_CSP },
      });
    },
  );
  await page.addInitScript(() => {
    // The debug panel opens on localhost and is a known exception with its inline <style>
    sessionStorage.setItem("flows-debug-enabled", "false");
    const violations: string[] = [];
    (window as unknown as { cspViolations: string[] }).cspViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI} ${event.sample}`);
    });
  });
});

const getBlock = (block: Partial<Block> & Pick<Block, "componentType" | "data">): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "component",
  componentLibraryName: "BasicsV2",
  exitNodes: [],
  slottable: false,
  ...block,
});

const run = (packageName: string) => {
  test(`${packageName} - built-in components work with a strict Content Security Policy`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getBlock({ componentType: "BasicsV2Modal", data: { title: "Modal", body: "Modal body" } }),
      getBlock({
        componentType: "BasicsV2Card",
        data: { title: "Card", body: "Card body", width: "320" },
        slottable: true,
        slotId: "my-slot",
      }),
      getBlock({
        componentType: "BasicsV2Tooltip",
        data: { title: "Tooltip", body: "Tooltip body", targetElement: "h1" },
      }),
      getBlock({
        componentType: "BasicsV2Hint",
        data: { title: "Hint", body: "Hint body", targetElement: "h2" },
      }),
      getBlock({
        componentType: "BasicsV2FloatingChecklist",
        data: {
          widgetTitle: "Checklist",
          popupTitle: "Popup title",
          popupDescription: "Popup description",
          defaultOpen: true,
          items: [{ title: "Item 1", description: "Item description" }],
        },
        propertyMeta: [
          {
            type: "state-memory",
            key: "items.0.completed",
            value: false,
            triggers: [{ type: "manual" }],
          },
        ],
      }),
      getBlock({
        type: "survey",
        blockStateId: randomUUID(),
        componentType: "BasicsV2SurveyPopover",
        data: {},
        survey: {
          id: randomUUID(),
          questions: [
            {
              id: randomUUID(),
              type: "freeform",
              title: "Question",
              description: "",
              optional: false,
            },
          ],
        },
      }),
    ]);
    await page.goto(`/${packageName}.html`);

    await expect(page.locator(".flows_basicsV2_modal_modal")).toBeVisible();
    await expect(page.locator(".flows_basicsV2_card")).toHaveCSS("max-width", "320px");
    await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toBeVisible();
    await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
    await expect(page.locator(".flows_basicsV2_survey_popover")).toBeVisible();
    await expect(page.locator(".flows_basicsV2_progress_indicator")).toHaveAttribute(
      "style",
      /width: 0%/,
    );
    await page.waitForTimeout(500);
    expect(
      await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations),
    ).toEqual([]);
  });
};

run("js");
run("react");
