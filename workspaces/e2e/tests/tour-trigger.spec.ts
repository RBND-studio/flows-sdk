import type { Block, TourTrigger, TourTriggerExpression, TourTriggerType } from "@flows/shared";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import {
  getSlotTour,
  getSurvey,
  getTour,
  getTourStep,
  gotoAndWaitForBlocks,
  mockBlocksEndpoint,
} from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getTwoStepTour = (tour: {
  tour_trigger?: TourTriggerExpression[];
  currentTourIndex?: number;
}): Block =>
  getTour({
    tourBlocks: [
      getTourStep({ data: { title: "Hello", body: "", dismissible: true } }),
      getTourStep({ data: { title: "World", body: "", dismissible: false } }),
    ],
    ...tour,
  });

const getTriggeredSurvey = (tour_trigger: TourTriggerExpression[]): Block =>
  getSurvey(
    [
      {
        id: "question-1",
        type: "freeform",
        title: "Hello",
        description: "Question",
        optional: true,
      },
      {
        id: "question-2",
        type: "freeform",
        title: "World",
        description: "Question",
        optional: true,
      },
    ],
    { tour_trigger: { $and: tour_trigger } },
  );

const run = (packageName: string) => {
  test.describe("tour", () => {
    test(`${packageName} - should start tour`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({
          tour_trigger: [{ type: "navigation", operator: "eq", values: [`/wrong`] }],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await mockBlocksEndpoint(page, [
        getTwoStepTour({
          tour_trigger: [{ type: "navigation", operator: "eq", values: [`/${packageName}.html`] }],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should not exit tour`, async ({ page }) => {
      const tour = getTwoStepTour({
        tour_trigger: [{ type: "navigation", operator: "eq", values: [`/${packageName}.html`] }],
      });
      await mockBlocksEndpoint(page, [tour]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
      // Not with a button of the page, the overlay of the modal takes clicks on it
      await page.evaluate(() => {
        window.history.pushState({}, "", `${window.location.pathname}?v=1`);
      });
      await expect(page).toHaveURL(`/${packageName}.html?v=1`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should ignore trigger with running tour`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({
          currentTourIndex: 1,
          tour_trigger: [{ type: "navigation", operator: "eq", values: [`/wrong`] }],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("World", { exact: true })).toBeVisible();
    });
    test(`${packageName} - click`, async ({ page }) => {
      const tour = getTwoStepTour({ tour_trigger: [{ type: "click", value: "h1" }] });
      await mockBlocksEndpoint(page, [tour]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - dom element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({ tour_trigger: [{ type: "dom-element", value: "h5" }] }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await mockBlocksEndpoint(page, [
        getTwoStepTour({ tour_trigger: [{ type: "dom-element", value: "h1" }] }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - not dom element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({ tour_trigger: [{ type: "not-dom-element", value: "h1" }] }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await mockBlocksEndpoint(page, [
        getTwoStepTour({ tour_trigger: [{ type: "not-dom-element", value: "h5" }] }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should start tour after navigating to the matching page`, async ({
      page,
    }) => {
      await mockBlocksEndpoint(
        page,
        [
          getTwoStepTour({
            tour_trigger: [{ type: "navigation", operator: "contains", values: ["?v=1"] }],
          }),
          getSlotTour({ text: "Loaded" }),
        ],
        { tour_concurrency: true },
      );
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Loaded", { exact: true })).toBeVisible();
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.getByText("changeLocation", { exact: true }).click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should start tour once the element is added to the page`, async ({
      page,
    }) => {
      await mockBlocksEndpoint(
        page,
        [
          getTwoStepTour({ tour_trigger: [{ type: "dom-element", value: "h5" }] }),
          getSlotTour({ text: "Loaded" }),
        ],
        { tour_concurrency: true },
      );
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Loaded", { exact: true })).toBeVisible();
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.evaluate(() => document.body.append(document.createElement("h5")));
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should start tour once the element is removed from the page`, async ({
      page,
    }) => {
      await page.addInitScript(() =>
        addEventListener("DOMContentLoaded", () =>
          document.body.append(document.createElement("h5")),
        ),
      );
      await mockBlocksEndpoint(
        page,
        [
          getTwoStepTour({ tour_trigger: [{ type: "not-dom-element", value: "h5" }] }),
          getSlotTour({ text: "Loaded" }),
        ],
        { tour_concurrency: true },
      );
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Loaded", { exact: true })).toBeVisible();
      await expect(page.locator("h5")).toBeAttached();
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h5").evaluate((el) => el.remove());
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - multiple expressions`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({
          tour_trigger: [
            { type: "click", value: "h1" },
            { type: "dom-element", value: "h1" },
            { type: "not-dom-element", value: "h5" },
            { type: "navigation", operator: "eq", values: [`/${packageName}.html`] },
          ],
        }),
      ]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should start with empty expressions`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({
          tour_trigger: [
            { type: "click", value: "" },
            { type: "dom-element", value: "" },
            { type: "not-dom-element", value: "" },
            { type: "navigation", operator: "eq", values: [""] },
            { type: "navigation", operator: "ne", values: [""] },
            { type: "navigation", operator: "eq", values: [] },
            { type: "navigation", values: [] },
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });
    test(`${packageName} - shouldn't start tour with invalid tour trigger config`, async ({
      page,
      allowApiMismatch,
    }) => {
      allowApiMismatch("A newer API could send a trigger format this SDK doesn't know", [
        "blocks[0].tour_trigger.$or",
      ]);
      const tour: Block = {
        ...getTwoStepTour({}),
        tour_trigger: { $or: [{ type: "dom-element", value: "h1" }] } as TourTrigger,
      };
      await mockBlocksEndpoint(page, [tour]);
      const consoleMessagePromise = page.waitForEvent("console", (msg) => {
        return msg
          .text()
          .includes("Aborting tour/survey start due to an unsupported trigger format.");
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await consoleMessagePromise;
    });
    test(`${packageName} - should not start tour with invalid expression`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTwoStepTour({ tour_trigger: [{ type: "unknown" as TourTriggerType, value: "..." }] }),
      ]);
      const consoleMessagePromise = page.waitForEvent("console", (msg) => {
        return msg
          .text()
          .includes("Aborting tour/survey start due to an unrecognized trigger type: unknown.");
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await consoleMessagePromise;
    });
  });

  test.describe("survey", () => {
    test(`${packageName} - should start survey`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([{ type: "navigation", operator: "eq", values: ["/wrong"] }]),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();

      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([
          { type: "navigation", operator: "eq", values: [`/${packageName}.html`] },
        ]),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - should not exit survey`, async ({ page }) => {
      const block = getTriggeredSurvey([
        { type: "navigation", operator: "eq", values: [`/${packageName}.html`] },
      ]);
      await mockBlocksEndpoint(page, [block]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
      await page.getByText("changeLocation", { exact: true }).click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - should ignore trigger with running survey`, async ({ page }) => {
      const block = getTriggeredSurvey([
        { type: "navigation", operator: "eq", values: ["/wrong"] },
      ]);
      await page.addInitScript((surveyBlockStateId) => {
        window.sessionStorage.setItem(
          "flows-running-surveys",
          JSON.stringify([surveyBlockStateId]),
        );
      }, block.blockStateId);
      await mockBlocksEndpoint(page, [block]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - click`, async ({ page }) => {
      const block = getTriggeredSurvey([{ type: "click", value: "h1" }]);
      await mockBlocksEndpoint(page, [block]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - dom element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [getTriggeredSurvey([{ type: "dom-element", value: "h5" }])]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();

      await mockBlocksEndpoint(page, [getTriggeredSurvey([{ type: "dom-element", value: "h1" }])]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - not dom element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([{ type: "not-dom-element", value: "h1" }]),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();

      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([{ type: "not-dom-element", value: "h5" }]),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - multiple expressions`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([
          { type: "click", value: "h1" },
          { type: "dom-element", value: "h1" },
          { type: "not-dom-element", value: "h5" },
          { type: "navigation", operator: "eq", values: [`/${packageName}.html`] },
        ]),
      ]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - should start with empty expressions`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([
          { type: "click", value: "" },
          { type: "dom-element", value: "" },
          { type: "not-dom-element", value: "" },
          { type: "navigation", operator: "eq", values: [""] },
          { type: "navigation", operator: "ne", values: [""] },
          { type: "navigation", operator: "eq", values: [] },
          { type: "navigation", values: [] },
        ]),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    });

    test(`${packageName} - shouldn't start survey with invalid tour trigger config`, async ({
      page,
      allowApiMismatch,
    }) => {
      allowApiMismatch("A newer API could send a trigger format this SDK doesn't know", [
        "blocks[0].tour_trigger.$or",
      ]);
      const block: Block = {
        ...getTriggeredSurvey([]),
        tour_trigger: { $or: [{ type: "dom-element", value: "h1" }] } as TourTrigger,
      };
      await mockBlocksEndpoint(page, [block]);
      const consoleMessagePromise = page.waitForEvent("console", (msg) => {
        return msg
          .text()
          .includes("Aborting tour/survey start due to an unsupported trigger format.");
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await consoleMessagePromise;
    });

    test(`${packageName} - should not start survey with invalid expression`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTriggeredSurvey([{ type: "unknown" as TourTriggerType, value: "..." }]),
      ]);
      const consoleMessagePromise = page.waitForEvent("console", (msg) => {
        return msg
          .text()
          .includes("Aborting tour/survey start due to an unrecognized trigger type: unknown.");
      });
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await consoleMessagePromise;
    });
    test(`${packageName} - should save running surveys to sessionStorage`, async ({ page }) => {
      const block = getTriggeredSurvey([{ type: "click", value: "h1" }]);
      await mockBlocksEndpoint(page, [block]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
      await page.getByText("Next", { exact: true }).click();
      await expect(page.getByText("World", { exact: true })).toBeVisible();
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.reload();
      await expect(page.getByText("World", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should be hidden with different block state ID`, async ({ page }) => {
      const block = getTriggeredSurvey([{ type: "click", value: "h1" }]);
      await mockBlocksEndpoint(page, [block]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
      await page.locator("h1").click();
      await expect(page.getByText("Hello", { exact: true })).toBeVisible();
      const surveyBlockWithDifferentBlockStateId: Block = {
        ...block,
        blockStateId: randomUUID(),
      };
      await mockBlocksEndpoint(page, [surveyBlockWithDifferentBlockStateId]);
      await page.reload();
      await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    });
  });
};

run("js");
run("react");
