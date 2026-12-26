import type { Block, PropertyMeta, TourStep } from "@flows/shared";
import { expect, test } from "./fixtures";
import { getBlock, getTour, getTourStep, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

type ActionValue = Extract<PropertyMeta, { type: "action" }>["value"];

const getActionBlock = (value: ActionValue): Block =>
  getBlock({
    componentType: "Action",
    data: { title: "Action Title" },
    propertyMeta: [{ key: "action", type: "action", value }],
    exitNodes: ["continue", "close"],
  });

const getActionStep = (value: ActionValue): TourStep =>
  getTourStep({
    componentType: "Action",
    data: { title: "Action Tour Title" },
    propertyMeta: [{ key: "action", type: "action", value }],
  });

const run = (packageName: string) => {
  // The custom `Action` component uses the URL from its props as it is
  test(`${packageName} - unsafe url in data without property meta`, async ({ page }) => {
    const action = { label: "Unsafe", url: "javascript:alert(1)" };
    const block = getActionBlock({ label: "" });
    const tourStep = getActionStep({ label: "" });
    await mockBlocksEndpoint(page, [
      { ...block, data: { ...block.data, action }, propertyMeta: [] },
      getTour({
        tourBlocks: [{ ...tourStep, data: { ...tourStep.data, action }, propertyMeta: [] }],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByRole("button", { name: "Unsafe", exact: true })).toHaveCount(2);
    await expect(page.locator("a", { hasText: "Unsafe" })).toHaveCount(0);
  });

  test.describe("workflow block", () => {
    test(`${packageName} - url`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getActionBlock({
          label: "Example",
          url: "https://example.com",
          openInNew: true,
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Action Title", { exact: true })).toBeVisible();
      const linkEl = page.getByText("Example", { exact: true });
      await expect(linkEl).toBeVisible();
      await expect(linkEl).toHaveAttribute("href", "https://example.com");
      await expect(linkEl).toHaveAttribute("target", "_blank");
    });
    test(`${packageName} - transition`, async ({ page }) => {
      const block = getActionBlock({
        label: "TransitionBtn",
        exitNode: "continue",
      });
      await mockBlocksEndpoint(page, [block]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Action Title", { exact: true })).toBeVisible();
      const buttonEl = page.getByRole("button", { name: "TransitionBtn", exact: true });
      await expect(buttonEl).toBeVisible();
      const reqPromise = page.waitForRequest((req) => {
        const body = req.postDataJSON();
        return (
          req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
          body.name === "transition" &&
          body.blockId === block.id
        );
      });
      await buttonEl.click();
      await reqPromise;
    });
  });
  test.describe("tour block", () => {
    test(`${packageName} - url`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getActionStep({
              label: "Example",
              url: "https://example.com",
              openInNew: true,
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Action Tour Title", { exact: true })).toBeVisible();
      const linkEl = page.getByText("Example", { exact: true });
      await expect(linkEl).toBeVisible();
      await expect(linkEl).toHaveAttribute("href", "https://example.com");
      await expect(linkEl).toHaveAttribute("target", "_blank");
    });
    test(`${packageName} - should navigate to URL from current step`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getActionStep({
              label: "Continue",
              exitNode: "continue",
              url: "/step1",
            }),
            getActionStep({
              label: "Continue",
              exitNode: "continue",
              url: "/step2",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Action Tour Title", { exact: true })).toBeVisible();
      const linkEl = page.getByText("Continue", { exact: true });
      await expect(linkEl).toBeVisible();
      await linkEl.click();
      expect(page.url()).toContain("/step1");
    });
    test(`${packageName} - transition`, async ({ page }) => {
      const block = getTour({
        tourBlocks: [
          getActionStep({
            label: "TransitionBtn",
            exitNode: "continue",
          }),
        ],
      });
      await mockBlocksEndpoint(page, [block]);

      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Action Tour Title", { exact: true })).toBeVisible();
      const buttonEl = page.getByRole("button", { name: "TransitionBtn", exact: true });
      const reqPromise = page.waitForRequest((req) => {
        const body = req.postDataJSON();
        return (
          req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
          body.name === "transition" &&
          body.propertyKey === "complete" &&
          body.blockId === block.id
        );
      });
      await expect(buttonEl).toBeVisible();
      await buttonEl.click();
      await reqPromise;
    });
  });
};

run("js");
run("react");
