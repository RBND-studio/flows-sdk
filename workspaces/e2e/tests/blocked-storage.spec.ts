import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getBlock, getSurvey, getTour, getTourStep, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
  // What a browser does that blocks site data: even reading the property throws
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, name, {
        get: () => {
          throw new DOMException("Access is denied for this document.", "SecurityError");
        },
      });
    }
  });
});

const collectPageErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

const run = (packageName: string) => {
  test(`${packageName} - should render a tour without browser storage`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: ["Step one", "Step two"].map((title) =>
          getTourStep({ data: { title, body: "" } }),
        ),
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step one", { exact: true })).toBeVisible();
    // Without this event the tour starts again on the next page load
    const tourUpdate = page.waitForRequest(
      (req) =>
        req.url().endsWith("/v2/sdk/events") &&
        req.postDataJSON().name === "tour-update" &&
        req.postDataJSON().properties.currentTourIndex === 1,
    );
    await page.getByText("Continue", { exact: true }).click();
    await tourUpdate;
    await expect(page.getByText("Step two", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step two", { exact: true })).toBeHidden();
    await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test(`${packageName} - should open and close a checklist without browser storage`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getBlock({
        componentType: "BasicsV2FloatingChecklist",
        data: {
          widgetTitle: "Open checklist",
          popupTitle: "My checklist",
          items: [{ title: "Item 1", description: "" }],
          defaultOpen: false,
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
    ]);
    await page.goto(`/${packageName}.html`);
    const widget = page.getByText("Open checklist", { exact: true });
    const title = page.getByText("My checklist", { exact: true });
    await widget.click();
    await expect(title).toBeVisible();
    await widget.click();
    await expect(title).toBeHidden();
    expect(errors).toEqual([]);
  });

  test(`${packageName} - should submit a survey without browser storage`, async ({ page }) => {
    const errors = collectPageErrors(page);
    const block = getSurvey(
      [
        { id: "1", type: "freeform", title: "Question 1", description: "", optional: false },
        { id: "2", type: "freeform", title: "Question 2", description: "", optional: false },
      ],
      { data: { nextButtonLabel: "Next", submitButtonLabel: "Send", autoCloseAfterSubmit: true } },
    );
    await mockBlocksEndpoint(page, [block]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
    await page.getByRole("textbox").fill("First");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("Question 2", { exact: true })).toBeVisible();
    await page.getByRole("textbox").fill("Second");

    const submit = page.waitForRequest(
      (req) =>
        req.url().endsWith("/v2/sdk/survey") && req.postDataJSON().surveyId === block.survey?.id,
    );
    await page.getByRole("button", { name: "Send" }).click();
    await submit;
    await expect(page.getByText("Question 2", { exact: true })).toBeHidden();
    expect(errors).toEqual([]);
  });

  test(`${packageName} - should use the debug panel without browser storage`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, []);
    await page.goto(`/${packageName}.html?customDebugShortcut=true`);
    await page.locator(".flows-debug-menu").click();
    await page.locator(".flows-debug-item").filter({ hasText: "Settings" }).click();
    await page.locator("#debug-panel-position").selectOption("top-left");
    await expect(page.locator(".flows-debug-top-left")).toBeVisible();
    await page.keyboard.press("F2");
    await expect(page.locator(".flows-debug")).toBeHidden();
    await page.keyboard.press("F2");
    await expect(page.locator(".flows-debug-popover")).toBeVisible();
    expect(errors).toEqual([]);
  });
};

run("js");
run("react");
