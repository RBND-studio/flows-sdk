import type {
  ApiSurvey,
  ApiSurveyQuestion,
  Block,
  PropertyMeta,
  TourStep,
  TourTriggerExpression,
} from "@flows/shared";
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
  propertyMeta: [],
  exitNodes: [],
  slottable: false,
});

export const getApiSurvey = (questions: ApiSurveyQuestion[]): ApiSurvey => ({
  id: randomUUID(),
  // oxlint-disable-next-line typescript/no-deprecated - the API still sends it in every survey
  blockStateId: randomUUID(),
  questions,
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

/**
 * A tour that shows a card in the slot of the test page as soon as the SDK evaluates tour triggers.
 * To check that another tour doesn't start, mock both with `tour_concurrency` and wait for the
 * card first: the blocks response arrives before the SDK decides which tours to start.
 */
export const getSlotTour = ({ key, text }: { key?: string; text: string }): Block =>
  getTour({
    tour_trigger: [{ type: "dom-element", value: "h1" }],
    tourBlocks: [
      {
        ...getTourStep({ componentType: "Card", key, data: { text }, propertyMeta: [] }),
        slottable: true,
        slotId: "my-slot",
      },
    ],
  });
