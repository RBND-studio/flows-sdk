import type { Block } from "@flows/shared";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import { getSlotTour, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getCard = (props: { key?: string; slotIndex?: number; text: string }): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  key: props.key,
  type: "component",
  componentType: "Card",
  data: { text: props.text },
  exitNodes: [],
  slottable: true,
  slotId: "my-slot",
  slotIndex: props.slotIndex,
  propertyMeta: [],
});

const run = (packageName: string) => {
  test(`${packageName} - should render empty slot`, async ({ page }) => {
    await mockBlocksEndpoint(page, []);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Slot placeholder", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should render block in slot and hide placeholder`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getCard({ text: "Hello world" })]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Slot placeholder", { exact: true })).toBeHidden();
    await expect(page.getByText("Hello world", { exact: true })).toBeVisible();
    await expect(page.locator(".flows-card")).toBeVisible();
  });
  test(`${packageName} - should sort blocks by slotIndex`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getCard({ text: "block number one" }),
      getCard({ text: "block number two" }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows-card").nth(0).locator(".card-text")).toHaveText(
      "block number one",
    );
    await expect(page.locator(".flows-card").nth(1).locator(".card-text")).toHaveText(
      "block number two",
    );

    await mockBlocksEndpoint(page, [
      getCard({ text: "block number one", slotIndex: 1 }),
      getCard({ text: "block number two" }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows-card").nth(0).locator(".card-text")).toHaveText(
      "block number two",
    );
    await expect(page.locator(".flows-card").nth(1).locator(".card-text")).toHaveText(
      "block number one",
    );

    await mockBlocksEndpoint(page, [
      getCard({ text: "block number one", slotIndex: 1 }),
      getCard({ text: "block number two", slotIndex: 2 }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows-card").nth(0).locator(".card-text")).toHaveText(
      "block number one",
    );
    await expect(page.locator(".flows-card").nth(1).locator(".card-text")).toHaveText(
      "block number two",
    );
  });
  test(`${packageName} - should limit rendered blocks by slot limit`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getCard({ text: "block number one" }),
      getCard({ text: "block number two" }),
    ]);
    await page.goto(`/${packageName}.html?slotLimit=1`);
    await expect(page.getByText("block number one", { exact: true })).toBeVisible();
    await expect(page.getByText("block number two", { exact: true })).toBeHidden();
    await mockBlocksEndpoint(page, [
      getCard({ text: "block number one" }),
      getCard({ text: "block number two" }),
    ]);
    await page.goto(`/${packageName}.html?slotLimit=2`);
    await expect(page.getByText("block number one", { exact: true })).toBeVisible();
    await expect(page.getByText("block number two", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should return slot blocks with their keys`, async ({ page }) => {
    const cardWithKey = getCard({ key: "my-block-key", text: "Card with key" });
    const cardWithoutKey = getCard({ text: "Card without key" });
    const tour = getSlotTour({ key: "my-step-key", text: "Tour step" });
    const step = tour.tourBlocks?.[0];
    await mockBlocksEndpoint(page, [cardWithKey, cardWithoutKey, tour]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".current-slot-blocks")).toHaveText(
      JSON.stringify([
        {
          id: cardWithKey.id,
          type: "component",
          component: "Card",
          props: {
            __flows: {
              id: cardWithKey.id,
              key: "my-block-key",
              workflowId: cardWithKey.workflowId,
              freeOrg: false,
            },
            text: "Card with key",
          },
        },
        {
          id: cardWithoutKey.id,
          type: "component",
          component: "Card",
          props: {
            __flows: {
              id: cardWithoutKey.id,
              workflowId: cardWithoutKey.workflowId,
              freeOrg: false,
            },
            text: "Card without key",
          },
        },
        {
          id: step?.id,
          tourBlockId: tour.id,
          type: "tour-component",
          component: "Card",
          props: {
            __flows: {
              id: step?.id,
              key: "my-step-key",
              workflowId: step?.workflowId,
              tourVisibleStepCount: 1,
              tourVisibleStepIndex: 0,
              freeOrg: false,
            },
            text: "Tour step",
          },
        },
      ]),
    );
  });
};

run("js");
run("react");
