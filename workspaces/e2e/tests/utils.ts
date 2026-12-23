import type { Block, PropertyMeta, TourStep, TourTriggerExpression } from "@flows/shared";
import type { Page } from "@playwright/test";
import { randomUUID } from "crypto";

export const mockBlocksEndpoint = async (
  page: Page,
  blocks: Block[],
  options?: { free_org?: boolean; tour_concurrency?: boolean },
): Promise<void> => {
  const { free_org = false, tour_concurrency = false } = options ?? {};

  await page.route("**/v2/sdk/blocks", async (route) => {
    await route.fulfill({ json: { blocks, meta: { free_org, tour_concurrency } } });
  });
};

/**
 * Opens the page and waits until the SDK has received its blocks. A click trigger fired before
 * that starts nothing, and `toBeHidden()` passes whether or not the blocks have loaded.
 */
export const gotoAndWaitForBlocks = async (page: Page, url: string): Promise<void> => {
  const blocksResponse = page.waitForResponse("**/v2/sdk/blocks");
  await page.goto(url);
  await blocksResponse;
};

export const getBlock = ({
  componentType = "BasicsV2Modal",
}: {
  componentType?: string;
}): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "component",
  componentType,
  data: {},
  exitNodes: [],
  slottable: false,
});

export const getTour = ({
  tourBlocks,
  tour_trigger,
  tourSessionEndAction,
}: {
  tourBlocks: TourStep[];
  tour_trigger?: TourTriggerExpression[];
  tourSessionEndAction?: string;
}): Block => ({
  id: randomUUID(),
  blockStateId: randomUUID(),
  workflowId: randomUUID(),
  type: "tour",
  data: {},
  exitNodes: ["complete", "cancel"],
  slottable: false,
  propertyMeta: [],
  tourBlocks,
  tour_trigger: tour_trigger ? { $and: tour_trigger } : undefined,
  tourSessionEndAction,
});

export const getTourStep = ({
  componentType = "BasicsV2Modal",
  key,
  data = {},
  propertyMeta,
}: {
  componentType?: string;
  key?: string;
  data?: Record<string, unknown>;
  propertyMeta?: PropertyMeta[];
}): TourStep => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  data,
  key,
  slottable: false,
  type: "tour-component",
  componentType,
  propertyMeta: propertyMeta ?? [
    {
      type: "action",
      key: "primaryButton",
      value: { label: "Continue", exitNode: "continue" },
    },
    {
      type: "action",
      key: "secondaryButton",
      value: { label: "Previous", exitNode: "previous" },
    },
  ],
});
