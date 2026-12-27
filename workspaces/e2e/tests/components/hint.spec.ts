import type { Block, TourStep } from "@flows/shared";
import { expect, test } from "../fixtures";
import { getBlock, getTour, getTourStep, mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getHint = (block: Partial<Block> = {}): Block =>
  getBlock({
    componentType: "BasicsV2Hint",
    data: { title: "Hint title", body: "Hint body", targetElement: "h1", dismissible: true },
    exitNodes: ["continue", "close"],
    ...block,
  });

const getHintStep = ({
  title,
  hideProgress = false,
  ...step
}: { title: string; hideProgress?: boolean } & Partial<TourStep>): TourStep =>
  getTourStep({
    componentType: "BasicsV2Hint",
    data: { title, body: "Hint body", targetElement: "h1", dismissible: true, hideProgress },
    ...step,
  });

const run = (packageName: string) => {
  test.describe("workflow", () => {
    test(`${packageName} - should render workflow hint`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getHint({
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
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await page.locator(".flows_basicsV2_hint_hotspot").click();

      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toMatchAriaSnapshot(
        `- button "Open hint"`,
      );
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toMatchAriaSnapshot(`
      - paragraph: Hint title
      - paragraph: Hint body
      - button "Cancel"
      - button "Continue"
      - button "Close":
        - img
      `);

      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeVisible();
      await expect(page.getByText("Hint title", { exact: true })).toBeVisible();
      await expect(page.getByText("Hint body", { exact: true })).toBeVisible();
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeHidden();
    });
    test(`${packageName} - should hide footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getHint({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await page.locator(".flows_basicsV2_hint_hotspot").click();
      await expect(page.locator(".flows_basicsV2_tooltip_footer")).toBeHidden();
    });
    test(`${packageName} - should add data attribute to target element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getHint({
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
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator("h1")).toHaveAttribute("data-flows-hint-target");
      await page.locator(".flows_basicsV2_hint_hotspot").click();
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeHidden();
      await expect(page.locator("h1")).not.toHaveAttribute("data-flows-hint-target");
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getHint({})], { free_org: true });
      await page.goto(`/${packageName}.html`);
      const hotspotButton = page.locator(".flows_basicsV2_hint_hotspot");
      const tooltip = page.locator(".flows_basicsV2_hint_tooltip");
      await hotspotButton.click();
      await expect(tooltip).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getHint({})]);
      await page.goto(`/${packageName}.html`);
      await hotspotButton.click();
      await expect(tooltip).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeHidden();
    });
  });

  test.describe("tour", () => {
    test(`${packageName} - should render tour hint`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [getHintStep({ title: "Step 1" }), getHintStep({ title: "Step 2" })],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await page.locator(".flows_basicsV2_hint_hotspot").click();
      await expect(page.locator(".flows_basicsV2_dots")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_dots_dot")).toHaveCount(2);
      await expect(page.locator(".flows_basicsV2_dots_dot_active")).toHaveCount(1);

      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toMatchAriaSnapshot(`
        - paragraph: Step 1
        - paragraph: Hint body
        - button "Continue"
        - button "Close":
          - img
        `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await page.locator(".flows_basicsV2_hint_hotspot").click();

      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toMatchAriaSnapshot(`
          - paragraph: Step 2
          - paragraph: Hint body
          - button "Previous"
          - button "Continue"
          - button "Close":
            - img
          `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Hint title", { exact: true })).toBeHidden();
    });
    test(`${packageName} - should hide footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [getHintStep({ title: "Hint title", propertyMeta: [], hideProgress: true })],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_hint_hotspot")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_hint_tooltip")).toBeHidden();
      await page.locator(".flows_basicsV2_hint_hotspot").click();
      await expect(page.locator(".flows_basicsV2_tooltip_footer")).toBeHidden();
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getHintStep({ title: "" })] })], {
        free_org: true,
      });
      await page.goto(`/${packageName}.html`);
      const hotspotButton = page.locator(".flows_basicsV2_hint_hotspot");
      const tooltip = page.locator(".flows_basicsV2_hint_tooltip");
      await hotspotButton.click();
      await expect(tooltip).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getHintStep({ title: "" })] })], {
        free_org: false,
      });
      await page.goto(`/${packageName}.html`);
      await hotspotButton.click();
      await expect(tooltip).toBeVisible();
      await expect(page.locator(".flows_basicsV2_tooltip_branding")).toBeHidden();
    });
  });
};

run("js");
run("react");
