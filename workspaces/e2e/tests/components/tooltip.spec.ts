import type { Block, TourStep } from "@flows/shared";
import { expect, test } from "../fixtures";
import { getBlock, getTour, getTourStep, mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getTooltip = ({
  targetElement,
  ...block
}: { targetElement: string } & Partial<Block>): Block =>
  getBlock({
    componentType: "BasicsV2Tooltip",
    data: { title: "Tooltip title", body: "Tooltip body", targetElement, dismissible: true },
    exitNodes: ["continue", "close"],
    ...block,
  });

const getTooltipStep = ({
  title,
  hideProgress = false,
  ...step
}: { title: string; hideProgress?: boolean } & Partial<TourStep>): TourStep =>
  getTourStep({
    componentType: "BasicsV2Tooltip",
    data: { title, body: "Tooltip body", targetElement: "h1", dismissible: true, hideProgress },
    ...step,
  });

const run = (packageName: string) => {
  test.describe("workflow", () => {
    test(`${packageName} - shouldn't render without target element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTooltip({ targetElement: "" })]);
      let querySelectorError = false;
      page.on("console", (msg) => {
        if (msg.type() === "error" && msg.text().includes("Failed to execute 'querySelector'")) {
          querySelectorError = true;
        }
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeHidden();
      // Check the React rendered H1 is still present
      await expect(page.locator("h1")).toBeVisible();
      expect(querySelectorError).toBe(false);
    });
    test(`${packageName} - shouldn't render without reference element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTooltip({ targetElement: "#invalid-element" })]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeHidden();
    });
    test(`${packageName} - should render with target element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTooltip({
          targetElement: "h1",
          propertyMeta: [
            {
              key: "primaryButton",
              type: "action",
              value: { label: "Continue", exitNode: "continue" },
            },
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toHaveAttribute(
        "data-overlay",
        "true",
      );
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toHaveAttribute(
        "data-placement",
        "bottom",
      );
      const overlayEl = page.locator(".flows_basicsV2_tooltip_overlay");
      await expect(overlayEl).toBeVisible();
      await expect(overlayEl).not.toHaveCSS("width", "0px");
      await expect(overlayEl).not.toHaveCSS("height", "0px");

      await expect(page.locator(".flows_basicsV2_tooltip_root")).toMatchAriaSnapshot(`
      - paragraph: Tooltip title
      - paragraph: Tooltip body
      - button "Continue"
      - button "Close":
        - img
      `);
    });

    test(`${packageName} - shouldn't render tooltip footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTooltip({ targetElement: "h1" })]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_footer")).toHaveCount(0);
    });
    test(`${packageName} - should render tooltip with both buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTooltip({
          targetElement: "h1",
          propertyMeta: [
            {
              key: "primaryButton",
              type: "action",
              value: { label: "Continue", exitNode: "continue" },
            },
            {
              key: "secondaryButton",
              type: "action",
              value: { label: "Cancel", exitNode: "close" },
            },
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_root")).toMatchAriaSnapshot(`
      - paragraph: Tooltip title
      - paragraph: Tooltip body
      - button "Cancel"
      - button "Continue"
      - button "Close":
        - img
      `);
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toBeHidden();
    });
    test(`${packageName} - should add data attribute to target element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTooltip({
          targetElement: "h1",
          propertyMeta: [
            {
              key: "primaryButton",
              type: "action",
              value: { label: "Continue", exitNode: "continue" },
            },
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeVisible();
      await expect(page.locator("h1")).toHaveAttribute("data-flows-tooltip-target");
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Tooltip title", { exact: true })).toBeHidden();
      await expect(page.locator("h1")).not.toHaveAttribute("data-flows-tooltip-target");
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTooltip({ targetElement: "h1" })], { free_org: true });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getTooltip({ targetElement: "h1" })], { free_org: false });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeHidden();
    });
  });

  test.describe("tour", () => {
    test(`${packageName} - should render tooltip`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [getTooltipStep({ title: "Step 1" }), getTooltipStep({ title: "Step 2" })],
        }),
      ]);
      await page.goto(`/${packageName}.html`);

      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toHaveAttribute(
        "data-overlay",
        "true",
      );
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toHaveAttribute(
        "data-placement",
        "bottom",
      );
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      await expect(page.getByText("Step 2", { exact: true })).toBeHidden();
      await expect(page.locator(".flows_basicsV2_dots")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_dots_dot")).toHaveCount(2);
      await expect(page.locator(".flows_basicsV2_dots_dot_active")).toHaveCount(1);
      const overlayEl = page.locator(".flows_basicsV2_tooltip_overlay");
      await expect(overlayEl).toBeVisible();
      await expect(overlayEl).not.toHaveCSS("width", "0px");
      await expect(overlayEl).not.toHaveCSS("height", "0px");

      await expect(page.locator(".flows_basicsV2_tooltip_root")).toMatchAriaSnapshot(`
        - paragraph: Step 1
        - paragraph: Tooltip body
        - button "Previous"
        - button "Continue"
        - button "Close":
          - img
        `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 1", { exact: true })).toBeHidden();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();

      await expect(page.locator(".flows_basicsV2_tooltip_root")).toMatchAriaSnapshot(`
          - paragraph: Step 2
          - paragraph: Tooltip body
          - button "Previous"
          - button "Continue"
          - button "Close":
            - img
          `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toBeHidden();
    });

    test(`${packageName} - shouldn't render tooltip footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getTooltipStep({ title: "Tooltip title", propertyMeta: [], hideProgress: true }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Tooltip title", { exact: true })).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_footer")).toHaveCount(0);
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getTooltipStep({ title: "" })] })], {
        free_org: true,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getTooltipStep({ title: "" })] })], {
        free_org: false,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeHidden();
    });
  });
};

run("js");
run("react");
