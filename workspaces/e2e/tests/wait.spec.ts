import type { TourStep } from "@flows/shared";
import type { Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getBlock, getTour, getTourStep, getWaitStep, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getModalStep = ({ title, wait }: { title: string; wait?: TourStep["tourWait"] }): TourStep =>
  getTourStep({
    data: { title, body: "", dismissible: false, hideOverlay: true },
    tourWait: wait,
  });

const waitForTourUpdate = (page: Page, currentTourIndex: number): Promise<Request> =>
  page.waitForRequest((req) => {
    if (!req.url().includes("/v2/sdk/events")) return false;
    const body = req.postDataJSON();
    return body.name === "tour-update" && body.properties.currentTourIndex === currentTourIndex;
  });

const run = (packageName: string) => {
  test(`${packageName} - should wait for next step`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getWaitStep({
            interaction: "click",
            element: "h1",
            page: { operator: "contains", value: ["?correct=true"] },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html?correct=true`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should go back over a wait step to the step before it`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getWaitStep({ interaction: "click", element: "h1" }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
    await page.getByText("Previous", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should go back over several wait steps in a row`, async ({ page }) => {
    const tour = getTour({
      tourBlocks: [
        getModalStep({ title: "Step 1" }),
        getModalStep({ title: "Step 2" }),
        getWaitStep({ interaction: "click", element: "h1" }),
        getWaitStep({ interaction: "click", element: "h2" }),
        getModalStep({ title: "Step 3" }),
      ],
    });
    await mockBlocksEndpoint(page, [{ ...tour, currentTourIndex: 4 }]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
    const tourUpdate = waitForTourUpdate(page, 1);
    await page.getByText("Previous", { exact: true }).click();
    await tourUpdate;
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Step 3", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should go back to the first wait step when only wait steps come before`, async ({
    page,
  }) => {
    const tour = getTour({
      tourBlocks: [
        getWaitStep({ interaction: "click", element: "h1" }),
        getWaitStep({ interaction: "click", element: "h2" }),
        getModalStep({ title: "Hello" }),
      ],
    });
    await mockBlocksEndpoint(page, [{ ...tour, currentTourIndex: 2 }]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    const backToFirstWait = waitForTourUpdate(page, 0);
    await page.getByText("Previous", { exact: true }).click();
    await backToFirstWait;
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    const firstWaitDone = waitForTourUpdate(page, 1);
    await page.locator("h1").click();
    await firstWaitDone;
    await page.locator("h2").click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should not trigger wait on incorrect page`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getWaitStep({
            interaction: "click",
            element: "h1",
            page: { operator: "contains", value: ["?correct=true"] },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should not trigger wait by clicking on incorrect element`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getWaitStep({
            interaction: "click",
            element: "h1",
            page: { operator: "contains", value: ["?correct=true"] },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html?correct=true`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h2").click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });

  test(`${packageName} - should wait for modal wait`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({
            title: "Hello",
            wait: {
              interaction: "click",
              element: "h1",
              page: { operator: "contains", value: ["?correct=true"] },
            },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html?correct=true`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should wait for a click on an element that the click removes`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello", wait: { interaction: "click", element: "#item" } }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await page.evaluate(() => {
      const item = document.createElement("button");
      item.id = "item";
      item.textContent = "Menu item";
      item.addEventListener("click", (event) => {
        item.remove();
        event.stopPropagation();
      });
      document.body.prepend(item);
    });
    await page.locator("#item").click();
    await expect(page.locator("#item")).toHaveCount(0);
    await expect(page.getByText("World", { exact: true })).toBeVisible();
  });
  test(`${packageName} - one click should finish only one step`, async ({ page }) => {
    const wait = { interaction: "click", element: "h1" } as const;
    // Contains the button that continues too
    const waitForModal = { interaction: "click", element: "body" } as const;
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Step 1", wait }),
          getModalStep({ title: "Step 2", wait }),
          getModalStep({ title: "Step 3", wait: waitForModal }),
          getModalStep({ title: "Step 4", wait: waitForModal }),
          getModalStep({ title: "Step 5" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    for (const [step, click] of [
      ["Step 2", () => page.locator("h1").click()],
      ["Step 3", () => page.locator("h1").click()],
      ["Step 4", () => page.getByText("Continue", { exact: true }).click()],
      ["Step 5", () => page.getByText("Continue", { exact: true }).click()],
    ] as const) {
      await click();
      await expect(page.getByText(step, { exact: true })).toBeVisible();
    }
  });
  for (const [button, transitions, nextStep] of [
    ["Close", ["cancel"], undefined],
    ["Continue", ["complete"], undefined],
    ["Previous", [], "Step 1"],
  ] as const) {
    test(`${packageName} - ${button} on the last step should count instead of the click that the step waits for`, async ({
      page,
    }) => {
      const tour = getTour({
        tourBlocks: [
          getModalStep({ title: "Step 1" }),
          getTourStep({
            data: { title: "Step 2", body: "", dismissible: true, hideOverlay: true },
            tourWait: { interaction: "click", element: "body" },
          }),
        ],
        currentTourIndex: 1,
      });
      const other = getBlock({
        exitNodes: ["close"],
        data: {
          title: "Other",
          body: "",
          dismissible: true,
          hideOverlay: true,
          position: "top-left",
        },
      });
      await mockBlocksEndpoint(page, [tour, other]);
      const sent: string[] = [];
      page.on("request", (request) => {
        if (!request.url().includes("/v2/sdk/events")) return;
        const { name, blockId, propertyKey, properties } = request.postDataJSON();
        if (name === "transition") sent.push(blockId === tour.id ? propertyKey : "other");
        if (name === "tour-update") sent.push(`step ${properties.currentTourIndex + 1}`);
      });
      await page.goto(`/${packageName}.html`);
      const dialog = page.locator(".flows_basicsV2_modal_modal");
      const step = dialog.filter({ hasText: "Step 2" });
      await step.getByRole("button", { name: button }).click();
      await expect(step).toHaveCount(0);
      if (nextStep) await expect(page.getByText(nextStep, { exact: true })).toBeVisible();
      // The events are sent in order, so nothing comes after this one
      await dialog.filter({ hasText: "Other" }).getByRole("button", { name: "Close" }).click();
      await expect.poll(() => sent).toContain("other");
      expect(sent).toEqual([...transitions, ...(nextStep ? ["step 1"] : []), "other"]);
    });
  }
  test(`${packageName} - click that ends a tour and starts another shouldn't interrupt the first`, async ({
    page,
  }) => {
    const first = getTour({
      tourSessionEndAction: "cancel",
      tourBlocks: [
        getModalStep({ title: "Step 1" }),
        getModalStep({ title: "Step 2", wait: { interaction: "click", element: "h1" } }),
      ],
      currentTourIndex: 1,
    });
    await mockBlocksEndpoint(page, [
      first,
      getTour({
        tour_trigger: [{ type: "click", value: "h1" }],
        tourBlocks: [getModalStep({ title: "Second tour" })],
      }),
    ]);
    const sent: string[] = [];
    page.on("request", (request) => {
      if (!request.url().includes("/v2/sdk/events")) return;
      const { name, blockId, propertyKey, properties } = request.postDataJSON();
      if (blockId !== first.id) return;
      if (name === "transition") sent.push(propertyKey);
      if (name === "tour-session-hint" && properties.interrupted) sent.push("interrupted");
    });
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    const complete = page.waitForRequest(
      (request) =>
        request.url().includes("/v2/sdk/events") &&
        request.postDataJSON().propertyKey === "complete",
    );
    await page.locator("h1").click();
    await complete;
    await expect(page.getByText("Second tour", { exact: true })).toBeVisible();
    expect(sent).toEqual(["complete"]);
  });
  test(`${packageName} - should not trigger modal wait on incorrect page`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({
            title: "Hello",
            wait: {
              interaction: "click",
              element: "h1",
              page: {
                operator: "contains",
                value: ["?correct=true"],
              },
            },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h1").click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });
  test(`${packageName} - should not trigger modal wait by clicking on incorrect element`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({
            title: "Hello",
            wait: {
              interaction: "click",
              element: "h1",
              page: { operator: "contains", value: ["?correct=true"] },
            },
          }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html?correct=true`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.locator("h2").click();
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
  });

  test(`${packageName} - should wait for delay wait`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getWaitStep({ interaction: "delay", ms: 1000 }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Hello", { exact: true })).toBeHidden();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.waitForTimeout(800);
    await expect(page.getByText("World", { exact: true })).toBeHidden({ timeout: 0 });
    await page.waitForTimeout(200);
    await expect(page.getByText("World", { exact: true })).toBeVisible({ timeout: 0 });
  });
  test(`${packageName} - should not trigger delay when step is not active`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Hello" }),
          getModalStep({ title: "Waiting 1000ms", wait: { interaction: "delay", ms: 1000 } }),
          getModalStep({ title: "World" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible();
    await expect(page.getByText("World", { exact: true })).toBeHidden();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Waiting 1000ms", { exact: true })).toBeVisible();
    await page.getByText("Previous", { exact: true }).click();
    await page.waitForTimeout(1000);
    await expect(page.getByText("Hello", { exact: true })).toBeVisible({ timeout: 0 });
    await expect(page.getByText("World", { exact: true })).toBeHidden({ timeout: 0 });
  });
  test(`${packageName} - should trigger wait on dom element`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Step 1" }),
          getModalStep({
            title: "Step 2",
            wait: {
              interaction: "dom-element",
              element: "h1",
              page: { operator: "contains", value: ["?correct=true"] },
            },
          }),
          getModalStep({ title: "Step 3" }),
          getModalStep({
            title: "Step 4",
            wait: { interaction: "dom-element", element: ".wrong-el" },
          }),
          getModalStep({
            title: "Step 5",
            wait: {
              interaction: "dom-element",
              element: "h1",
              page: { operator: "contains", value: ["?correct=false"] },
            },
          }),
          getModalStep({ title: "Step 6" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html?correct=true`);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 4", { exact: true })).toBeVisible({ timeout: 0 });
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 5", { exact: true })).toBeVisible({ timeout: 0 });
  });
  test(`${packageName} - should trigger wait on not-dom element`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getTour({
        tourBlocks: [
          getModalStep({ title: "Step 1" }),
          getModalStep({
            title: "Step 2",
            wait: { interaction: "not-dom-element", element: ".wrong-el" },
          }),
          getModalStep({ title: "Step 3" }),
          getModalStep({
            title: "Step 4",
            wait: { interaction: "not-dom-element", element: "h1" },
          }),
          getModalStep({
            title: "Step 5",
            wait: {
              interaction: "not-dom-element",
              element: ".wrong-el",
              page: { operator: "contains", value: ["?correct=false"] },
            },
          }),
          getModalStep({ title: "Step 6" }),
        ],
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 4", { exact: true })).toBeVisible({ timeout: 0 });
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.getByText("Step 5", { exact: true })).toBeVisible({ timeout: 0 });
  });
};

run("js");
run("react");
