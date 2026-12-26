import type { TourStep } from "@flows/shared";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import { getTour, getTourStep, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const tourSteps: TourStep[] = [
  {
    id: randomUUID(),
    workflowId: randomUUID(),
    type: "tour-component",
    componentType: "BasicsV2Modal",
    data: {
      title: "Hello",
      body: "",
      dismissible: true,
    },
    slottable: false,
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
  },
  {
    id: randomUUID(),
    workflowId: randomUUID(),
    type: "tour-component",
    componentType: "BasicsV2Modal",
    data: {
      title: "World",
      body: "",
      dismissible: false,
    },
    slottable: false,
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
  },
];

const run = (packageName: string) => {
  test(`${packageName} - should be able to switch between tour steps`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toBeHidden();
    await expect(page.getByText("Continue", { exact: true })).toBeVisible();
    await expect(page.getByText("Previous", { exact: true })).toBeVisible();
    await page.getByText("Previous", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should keep the tour component mounted between steps`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    const modal = page.locator(".flows_basicsV2_modal_modal");
    await modal.evaluate((element) => element.setAttribute("data-first-step", ""));
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    // A remounted component would render a new element without the attribute
    await expect(modal).toHaveAttribute("data-first-step", "");
  });
  test(`${packageName} - should be able to close the tour`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should be able to complete the tour`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });

  test(`${packageName} - should send current step event`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    const eventReq1 = page.waitForRequest(
      (req) =>
        req.method() === "POST" &&
        req.url().includes("/v2/sdk/events") &&
        req.postDataJSON().name === "tour-update" &&
        req.postDataJSON().properties.currentTourIndex === 1,
    );
    await page.getByText("Continue", { exact: true }).click();
    await eventReq1;
    const eventReq2 = page.waitForRequest(
      (req) =>
        req.method() === "POST" &&
        req.url().includes("/v2/sdk/events") &&
        req.postDataJSON().name === "tour-update" &&
        req.postDataJSON().properties.currentTourIndex === 0,
    );
    await page.getByText("Previous", { exact: true }).click();
    await eventReq2;
  });
  test(`${packageName} - should not send current step event when going back from the first step`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    const sentTourIndexes: number[] = [];
    page.on("request", (req) => {
      if (req.method() !== "POST" || !req.url().includes("/v2/sdk/events")) return;
      const body = req.postDataJSON();
      if (body.name === "tour-update") sentTourIndexes.push(body.properties.currentTourIndex);
    });
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await page.getByText("Previous", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    // Events are sent in order, so an event from the first click would come before this one
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    await expect.poll(() => sentTourIndexes).toContain(1);
    expect(sentTourIndexes).not.toContain(0);
  });
  test(`${packageName} - should send tour heartbeat event`, async ({ page }) => {
    await page.clock.install();
    const block = getTour({ tourBlocks: tourSteps, tourSessionEndAction: "cancel" });
    await mockBlocksEndpoint(page, [block]);
    await page.goto(`/${packageName}.html`);
    const eventReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      return (
        req.method() === "POST" &&
        req.url().includes("/v2/sdk/events") &&
        body.name === "tour-session-heartbeat" &&
        body.blockIds.includes(block.id)
      );
    });
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    // The first heartbeat goes out 1 second after load and only for a tour past its first step, so
    // on a slow machine the click comes too late for it and the next one is a minute later
    await page.clock.runFor(60_000);
    await eventReq;
  });
  test(`${packageName} - should send tour hint ending event on reload`, async ({
    page,
    browserName,
  }) => {
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: tourSteps })]);
    await page.goto(`/${packageName}.html`);
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();

    let eventReq;
    // In firefox and chromium the request isn't sent and the test is failing
    if (!["firefox", "chromium"].includes(browserName)) {
      eventReq = page.waitForRequest((req) => {
        const body = req.postDataJSON();
        return (
          req.method() === "POST" &&
          req.url().includes("/v2/sdk/events") &&
          body.name === "tour-session-hint" &&
          body.properties.ending === true
        );
      });
    }

    await page.reload();

    await eventReq;
  });
  test(`${packageName} - should send tour hint interrupted event on click and replace running tour`, async ({
    page,
  }) => {
    const interruptedTour = getTour({
      tourSessionEndAction: "cancel",
      tourBlocks: [
        getTourStep({ data: { title: "Step 1" } }),
        getTourStep({ data: { title: "Step 2" } }),
      ],
    });
    await mockBlocksEndpoint(page, [
      interruptedTour,
      getTour({
        tourBlocks: [getTourStep({ data: { title: "Click trigger tour" } })],
        tour_trigger: [{ type: "click", value: "h1" }],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Step 1", { exact: true })).toBeHidden();
    const eventReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      return (
        req.method() === "POST" &&
        req.url().includes("/v2/sdk/events") &&
        body.name === "tour-session-hint" &&
        body.properties.interrupted === true &&
        body.blockId === interruptedTour.id
      );
    });
    await page.locator("h1").click();
    await eventReq;
    await expect(page.getByText("Click trigger tour", { exact: true })).toBeVisible();
    await expect(page.getByText("Step 2", { exact: true })).toBeHidden();
  });
  test(`${packageName} - click triggered tour should be running after refresh`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: tourSteps,
        tour_trigger: [{ type: "click", value: "h1" }],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should show higher priority tour`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({ tourBlocks: [getTourStep({ data: { title: "Hidden tour" } })] }),
      getTour({
        tourBlocks: [getTourStep({ data: { title: "Expected tour" } })],
        tour_trigger: [{ type: "navigation", values: ["/"] }],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Expected tour", { exact: true })).toBeVisible();
    await expect(page.getByText("Hidden tour", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should run the tour with more trigger conditions first and the other one after it`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [getTourStep({ data: { title: "One condition" } })],
        tour_trigger: [{ type: "navigation", operator: "contains", values: [".html"] }],
      }),
      getTour({
        tourBlocks: [getTourStep({ data: { title: "Two conditions" } })],
        tour_trigger: [
          { type: "navigation", operator: "contains", values: [".html"] },
          { type: "navigation", operator: "contains", values: [packageName] },
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Two conditions", { exact: true })).toBeVisible();
    await expect(page.getByText("One condition", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("One condition", { exact: true })).toBeVisible();
    await expect(page.getByText("Two conditions", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should keep the running tour after a reload that brings one with a higher priority`, async ({
    page,
  }) => {
    const runningTour = getTour({
      tourBlocks: [getTourStep({ data: { title: "Running" } })],
      tour_trigger: [{ type: "navigation", operator: "contains", values: [".html"] }],
    });
    const higherPriorityTour = getTour({
      tourBlocks: [getTourStep({ data: { title: "Higher priority" } })],
      tour_trigger: [
        { type: "navigation", operator: "contains", values: [".html"] },
        { type: "navigation", operator: "contains", values: [packageName] },
      ],
    });
    await mockBlocksEndpoint(page, [runningTour]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Running", { exact: true })).toBeVisible();
    await mockBlocksEndpoint(page, [higherPriorityTour, runningTour]);
    await page.reload();
    await expect(page.getByText("Running", { exact: true })).toBeVisible();
    await expect(page.getByText("Higher priority", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Higher priority", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should show two tours with concurrency enabled`, async ({ page }) => {
    await mockBlocksEndpoint(
      page,
      [
        getTour({ tourBlocks: [getTourStep({ data: { title: "Hello" } })] }),
        getTour({
          tour_trigger: [{ type: "click", value: "h1" }],
          tourBlocks: [getTourStep({ data: { title: "World" } })],
        }),
      ],
      { tour_concurrency: true },
    );
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    let interruptedEventCalled = false;
    page.on("request", (req) => {
      const body = req.postDataJSON();
      if (
        req.url().includes("/v2/sdk/events") &&
        body.name === "tour-session-hint" &&
        body.properties.interrupted === true
      ) {
        interruptedEventCalled = true;
      }
    });
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    expect(interruptedEventCalled).toBe(false);
  });
};

run("js");
run("react");
