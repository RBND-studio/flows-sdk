import type { ApiSurveyQuestion, Block, BlocksResponse, TourStep, TourWait } from "@flows/shared";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getBlock, getSurvey, getTour, getTourStep } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

// The API sends `null` for a field without a value, the shared mocks leave these fields out
const NULL_STEP_FIELDS = {
  componentLibraryName: null,
  key: null,
  slotIndex: null,
  page_targeting_operator: null,
  page_targeting_values: null,
} satisfies Partial<TourStep>;

const NULL_BLOCK_FIELDS = {
  ...NULL_STEP_FIELDS,
  tour_trigger: null,
  currentTourIndex: null,
  tourSessionEndAction: null,
} satisfies Partial<Block>;

const NULL_WAIT_FIELDS = { element: null, page: null, ms: null } satisfies TourWait;

const NULL_QUESTION_FIELDS = {
  lowerBoundLabel: null,
  upperBoundLabel: null,
  otherLabel: null,
  linkLabel: null,
  url: null,
  textPlaceholder: null,
  shuffleOptions: null,
  otherOption: null,
  displayType: null,
  minValue: null,
  maxValue: null,
  openInNew: null,
  options: null,
} satisfies Partial<ApiSurveyQuestion>;

const mockBlocks = async (page: Page, blocks: Block[]): Promise<void> => {
  const json: BlocksResponse = {
    blocks,
    meta: {
      usage_limited: null,
      free_org: null,
      signature_error_message: null,
      tour_concurrency: null,
    },
  };
  await page.route("**/v2/sdk/blocks", (route) => route.fulfill({ json }));
};

const run = (packageName: string) => {
  test(`${packageName} - should render a block with null fields`, async ({ page }) => {
    const block = getBlock({
      ...NULL_BLOCK_FIELDS,
      blockStateId: null,
      survey: null,
      componentType: "Card",
      data: { text: "Hello" },
      propertyMeta: [
        { key: "withoutTriggers", type: "state-memory", value: false, triggers: null },
        {
          key: "manual",
          type: "state-memory",
          value: false,
          triggers: [{ type: "manual", blockId: null, blockKey: null }],
        },
      ],
      slottable: true,
      slotId: "my-slot",
    });
    await mockBlocks(page, [block]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.locator(".current-slot-blocks")).toHaveText(
      JSON.stringify([
        {
          id: block.id,
          type: "component",
          component: "Card",
          props: {
            __flows: {
              id: block.id,
              key: null,
              workflowId: block.workflowId,
              componentLibraryName: null,
              freeOrg: false,
            },
            text: "Hello",
            withoutTriggers: { value: false, triggers: [] },
            manual: { value: false, triggers: [{ type: "manual", blockId: null, blockKey: null }] },
          },
        },
      ]),
    );
  });

  test(`${packageName} - should ignore a block with null slotId and componentType`, async ({
    page,
  }) => {
    await mockBlocks(page, [
      getBlock({ ...NULL_BLOCK_FIELDS, slottable: true, slotId: null, data: { title: "No slot" } }),
      getBlock({ ...NULL_BLOCK_FIELDS, componentType: null, data: { title: "No component" } }),
      getBlock({ ...NULL_BLOCK_FIELDS, data: { title: "Modal" } }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Modal", { exact: true })).toBeVisible();
    await expect(page.getByText("No slot", { exact: true })).toBeHidden();
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(1);
  });

  test(`${packageName} - should start a tour with null fields`, async ({ page }) => {
    const step = getTourStep({
      ...NULL_STEP_FIELDS,
      componentType: "Card",
      data: { text: "Tour step" },
      propertyMeta: [],
      slottable: true,
      slotId: "my-slot",
      tourWait: null,
    });
    const tour = getTour({
      ...NULL_BLOCK_FIELDS,
      componentType: null,
      slotId: null,
      survey: null,
      tour_trigger: [{ type: "navigation", value: null, values: null, operator: null }],
      tourBlocks: [step],
    });
    await mockBlocks(page, [tour]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Tour step", { exact: true })).toBeVisible();
    await expect(page.locator(".current-slot-blocks")).toHaveText(
      JSON.stringify([
        {
          id: step.id,
          tourBlockId: tour.id,
          type: "tour-component",
          component: "Card",
          props: {
            __flows: {
              id: step.id,
              key: null,
              workflowId: step.workflowId,
              componentLibraryName: null,
              tourVisibleStepCount: 1,
              tourVisibleStepIndex: 0,
              isTourStepWaiting: false,
              freeOrg: false,
            },
            text: "Tour step",
          },
        },
      ]),
    );
  });

  test(`${packageName} - should use defaults for null fields of survey questions`, async ({
    page,
  }) => {
    const types = [
      "freeform",
      "rating",
      "single-choice",
      "multiple-choice",
      "link",
      "end-screen",
    ] as const;
    const questionBase = { title: "Question", description: "", optional: true };
    const survey = getSurvey(
      types.map((type) => ({ ...questionBase, ...NULL_QUESTION_FIELDS, id: type, type })),
      NULL_BLOCK_FIELDS,
    );
    await mockBlocks(page, [survey]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Question", { exact: true })).toBeVisible();

    const [activeBlock] = JSON.parse((await page.locator(".current-blocks").textContent()) ?? "[]");
    const choiceDefaults = { otherOption: false, otherLabel: "", options: [] };
    const linkDefaults = { url: "", openInNew: false, linkLabel: "" };
    expect(activeBlock.props.survey.questions).toEqual(
      [
        { type: "freeform", placeholder: "" },
        {
          type: "rating",
          displayType: "numbers",
          minValue: 1,
          maxValue: 5,
          lowerBoundLabel: "",
          upperBoundLabel: "",
        },
        { type: "single-choice", ...choiceDefaults },
        { type: "multiple-choice", ...choiceDefaults },
        { type: "link", ...linkDefaults },
        { type: "end-screen", ...linkDefaults },
      ].map((question) => ({ ...questionBase, id: question.type, ...question })),
    );
  });

  // Not "navigation", which continues on every page when it has no page to wait for
  for (const interaction of ["click", "delay", "dom-element", "not-dom-element", null] as const) {
    test(`${packageName} - should stay on a step with a ${interaction} wait and null fields`, async ({
      page,
    }) => {
      await mockBlocks(page, [
        getTour({
          tourBlocks: [
            getTourStep({
              data: { title: "Step 1", body: "" },
              tourWait: { ...NULL_WAIT_FIELDS, interaction },
            }),
            getTourStep({ data: { title: "Step 2", body: "" } }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      // The SDK checks element waits 32 ms after the page changes
      await page.waitForTimeout(200);
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible({ timeout: 0 });
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    });
  }
};

run("js");
run("react");
