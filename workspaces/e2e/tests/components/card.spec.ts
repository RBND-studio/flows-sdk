import type { Block, TourStep } from "@flows/shared";
import { expect, test } from "../fixtures";
import { getBlock, getTour, getTourStep, mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getCard = ({
  dismissible = false,
  ...block
}: { dismissible?: boolean } & Partial<Block>): Block =>
  getBlock({
    componentType: "BasicsV2Card",
    slottable: true,
    slotId: "my-slot",
    data: { title: "Card title", body: "Card body", dismissible },
    exitNodes: ["close"],
    ...block,
  });

const getCardStep = ({
  title,
  hideProgress = false,
  dismissible = false,
  ...step
}: {
  title: string;
  hideProgress?: boolean;
  dismissible?: boolean;
} & Partial<TourStep>): TourStep =>
  getTourStep({
    componentType: "BasicsV2Card",
    slottable: true,
    slotId: "my-slot",
    data: { title, body: "Card body", dismissible, hideProgress },
    ...step,
  });

const run = (packageName: string) => {
  test.describe("workflow", () => {
    test(`${packageName} - should render card`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getCard({
          dismissible: true,
          propertyMeta: [
            {
              key: "primaryButton",
              type: "action",
              value: { label: "Example", url: "https://example.com", openInNew: true },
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
      await expect(page.locator(".flows_basicsV2_card")).toMatchAriaSnapshot(`
        - paragraph: Card title
        - paragraph: Card body
        - link "Example":
          - /url: https://example.com
        - button "Cancel"
        - button "Close":
          - img
      `);
      await page.locator(".flows_basicsV2_card_close").click();
      await expect(page.locator(".flows_basicsV2_card")).toBeHidden();
    });
    test(`${packageName} - shouldn't render footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getCard({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_card_footer")).toBeHidden();
      await expect(page.locator(".flows_basicsV2_card_close")).toBeHidden();
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getCard({})], { free_org: true });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card_branding_no_buttons")).toBeVisible();
      await mockBlocksEndpoint(page, [getCard({})]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card_branding_no_buttons")).toBeHidden();
    });
  });
  test.describe("tour", () => {
    test(`${packageName} - should render tour card`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getCardStep({ title: "Step 1", dismissible: true }),
            getCardStep({ title: "Step 2", dismissible: true }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);

      await expect(page.locator(".flows_basicsV2_card")).toBeVisible();
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      await expect(page.getByText("Step 2", { exact: true })).toBeHidden();
      await expect(page.locator(".flows_basicsV2_dots")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_dots_dot")).toHaveCount(2);
      await expect(page.locator(".flows_basicsV2_dots_dot_active")).toHaveCount(1);

      await expect(page.locator(".flows_basicsV2_card")).toMatchAriaSnapshot(`
        - paragraph: Step 1
        - paragraph: Card body
        - button "Previous"
        - button "Continue"
        - button "Close":
          - img
      `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 1", { exact: true })).toBeHidden();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();

      await expect(page.locator(".flows_basicsV2_card")).toMatchAriaSnapshot(`
        - paragraph: Step 2
        - paragraph: Card body
        - button "Previous"
        - button "Continue"
        - button "Close":
          - img
      `);

      await page.getByText("Continue", { exact: true }).click();
      await expect(page.locator(".flows_basicsV2_card")).toBeHidden();
    });
    test(`${packageName} - should hide footer without buttons`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getCardStep({
              title: "Card title",
              propertyMeta: [],
              hideProgress: true,
              dismissible: false,
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card")).toBeVisible();
      await expect(page.locator(".flows_basicsV2_dots")).toBeHidden();
      await expect(page.locator(".flows_basicsV2_card_footer")).toBeHidden();
      await expect(page.locator(".flows_basicsV2_card_close")).toBeHidden();
    });
    test(`${packageName} - should show branding with free org`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getCardStep({ title: "" })] })], {
        free_org: true,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card_branding_tour")).toBeVisible();
      await mockBlocksEndpoint(page, [getTour({ tourBlocks: [getCardStep({ title: "" })] })], {
        free_org: false,
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.locator(".flows_basicsV2_card_branding_tour")).toBeHidden();
    });
  });
};

run("js");
run("react");
