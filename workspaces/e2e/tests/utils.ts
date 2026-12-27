import type {
  ApiSurvey,
  ApiSurveyQuestion,
  Block,
  TourStep,
  TourTriggerExpression,
} from "@flows/shared";
import type { Page } from "@playwright/test";
import { randomUUID } from "crypto";
import { expect } from "./fixtures";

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

/** A slow machine can start an animation long after the click that causes it. */
export const waitForAnimations = async (page: Page): Promise<void> => {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const countRunning = (): number =>
          document
            .getAnimations()
            .filter(
              ({ playState, effect }) =>
                playState !== "finished" && effect?.getTiming().iterations !== Infinity,
            ).length;
        const running = countRunning();
        if (running) return running;
        // WebKit can count an animation as finished before a frame applies its last styles
        await new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        return countRunning();
      }),
    )
    .toBe(0);
};

/** A modal without content. `block` overrides any field. */
export const getBlock = (block: Partial<Block> = {}): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "component",
  componentType: "BasicsV2Modal",
  data: {},
  propertyMeta: [],
  exitNodes: [],
  slottable: false,
  ...block,
});

const getApiSurvey = (questions: ApiSurveyQuestion[]): ApiSurvey => ({
  id: randomUUID(),
  // oxlint-disable-next-line typescript/no-deprecated - the API still sends it in every survey
  blockStateId: randomUUID(),
  questions,
});

/** A survey popover with these questions. `block` overrides any other field. */
export const getSurvey = (questions: ApiSurveyQuestion[], block: Partial<Block> = {}): Block =>
  getBlock({
    blockStateId: randomUUID(),
    type: "survey",
    componentType: "BasicsV2SurveyPopover",
    exitNodes: ["complete", "cancel"],
    survey: getApiSurvey(questions),
    ...block,
  });

/** A tour with these steps. `block` overrides any other field. */
export const getTour = ({
  tour_trigger,
  ...block
}: Omit<Partial<Block>, "tour_trigger" | "tourBlocks"> & {
  tourBlocks: TourStep[];
  tour_trigger?: TourTriggerExpression[];
}): Block =>
  getBlock({
    blockStateId: randomUUID(),
    type: "tour",
    componentType: undefined,
    exitNodes: ["complete", "cancel"],
    tour_trigger: tour_trigger ? { $and: tour_trigger } : undefined,
    ...block,
  });

/** A modal step with buttons to the next and previous step. `step` overrides any field. */
export const getTourStep = (step: Partial<TourStep> = {}): TourStep => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "tour-component",
  componentType: "BasicsV2Modal",
  data: {},
  propertyMeta: [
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
  slottable: false,
  ...step,
});

/** A step that shows nothing and waits for `tourWait`. */
export const getWaitStep = (tourWait: TourStep["tourWait"]): TourStep =>
  getTourStep({ type: "wait", componentType: undefined, propertyMeta: [], tourWait });

/**
 * A tour that shows a card in the slot of the test page as soon as the SDK evaluates tour triggers.
 * To check that another tour doesn't start, mock both with `tour_concurrency` and wait for the
 * card first: the blocks response arrives before the SDK decides which tours to start.
 */
export const getSlotTour = ({ key, text }: { key?: string; text: string }): Block =>
  getTour({
    tour_trigger: [{ type: "dom-element", value: "h1" }],
    tourBlocks: [
      getTourStep({
        componentType: "Card",
        key,
        data: { text },
        propertyMeta: [],
        slottable: true,
        slotId: "my-slot",
      }),
    ],
  });
