import type { Block, TourStep } from "@flows/shared";
import { expect, test } from "../fixtures";
import { getBlock, getTour, getTourStep, mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getModal = ({
  hideOverlay,
  dismissible,
  ...block
}: { hideOverlay?: boolean; dismissible?: boolean } & Partial<Block>): Block =>
  getBlock({
    data: { title: "Modal title", body: "Modal body", hideOverlay, dismissible },
    exitNodes: ["continue", "close"],
    ...block,
  });

const getModalStep = ({
  title,
  hideProgress = false,
  ...step
}: { title: string; hideProgress?: boolean } & Partial<TourStep>): TourStep =>
  getTourStep({
    data: { title, body: "Modal body", dismissible: true, hideProgress },
    ...step,
  });

const run = (packageName: string) => {
  test.describe("workflow", () => {
    test(`${packageName} - should render overlay by default and no close button`, async ({
      page,
    }) => {
      await mockBlocksEndpoint(page, [getModal({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_overlay")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_modal_close")).toBeHidden();

      await expect(page.locator(".flows_basicsV2_modal_wrapper")).toMatchAriaSnapshot(`
        - paragraph: Modal title
        - paragraph: Modal body
        `);
    });
    test(`${packageName} - should render overlay and close button by props`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          hideOverlay: true,
          dismissible: true,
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
      await expect(page.locator(".flows_basicsV2_modal_wrapper")).toMatchAriaSnapshot(`
        - paragraph: Modal title
        - paragraph: Modal body
        - button "Cancel"
        - button "Continue"
        - button "Close":
          - img
        `);
      await expect(page.getByText("Modal title", { exact: true })).toBeVisible();
      await expect(page.locator(".flows_basicsV2_modal_overlay")).toBeHidden();
      await expect(page.locator(".flows_basicsV2_modal_close")).toBeVisible();
      await page.locator(".flows_basicsV2_modal_close").click();
      await expect(page.getByText("Modal title", { exact: true })).toBeHidden();
    });
    test(`${packageName} - shouldn't render modal footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getModal({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_modal")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_modal_footer")).toBeHidden();
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getModal({})], { free_org: true });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getModal({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_branding")).toBeHidden();
    });
  });

  test.describe("tour", () => {
    test(`${packageName} - should render tour modal`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [getModalStep({ title: "Step 1" }), getModalStep({ title: "Step 2" })],
        }),
      ]);
      await page.goto(`/${packageName}.html`);

      await expect(page.locator(".flows_basicsV2_modal_modal")).toBeVisible();
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      await expect(page.getByText("Step 2", { exact: true })).toBeHidden();
      await expect(page.locator(".flows_basicsV2_dots")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_dots_dot")).toHaveCount(2);
      await expect(page.locator(".flows_basicsV2_dots_dot_active")).toHaveCount(1);

      await expect(page.locator(".flows_basicsV2_modal_wrapper")).toMatchAriaSnapshot(`
        - paragraph: Step 1
        - paragraph: Modal body
        - button "Previous"
        - button "Continue"
        - button "Close":
          - img
        `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 1", { exact: true })).toBeHidden();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();

      await expect(page.locator(".flows_basicsV2_modal_wrapper")).toMatchAriaSnapshot(`
          - paragraph: Step 2
          - paragraph: Modal body
          - button "Previous"
          - button "Continue"
          - button "Close":
            - img
          `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_modal_modal")).toBeHidden();
    });
    test(`${packageName} - should hide footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({ title: "Modal title", propertyMeta: [], hideProgress: true }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_modal")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_modal_footer")).toHaveCount(0);
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getModalStep({ title: "" })] })], {
        free_org: true,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_branding")).toBeVisible();
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getModalStep({ title: "" })] })], {
        free_org: false,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_modal_branding")).toBeHidden();
    });
  });
};

run("js");
run("react");
