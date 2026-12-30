import { expect, test } from "./fixtures";
import { getBlock, getSurvey, getTour, getTourStep, mockBlocksEndpoint } from "./utils";

// Only React has a component that renders a single block. The matching functions of `@flows/js`,
// `getCurrentSlotBlocks` and `addSlotBlocksChangeListener`, return data and are covered by
// slot.spec.ts, also through `<flows-slot>`, which is built with them.
const URL_WITH_CUSTOM_SLOT = "/react.html?customSlot=true";

const slot = { slottable: true, slotId: "my-slot" };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

test("react - should render blocks in a custom slot and run their actions", async ({ page }) => {
  const block = getBlock({
    ...slot,
    componentType: "BasicsV2Card",
    data: { title: "First card", body: "" },
    exitNodes: ["continue"],
    propertyMeta: [
      {
        type: "action",
        key: "primaryButton",
        value: { label: "Continue", exitNode: "continue" },
      },
    ],
  });
  await mockBlocksEndpoint(page, [
    block,
    getBlock({
      ...slot,
      componentType: "BasicsV2Card",
      data: { title: "Second card", body: "" },
    }),
  ]);
  await page.goto(URL_WITH_CUSTOM_SLOT);

  const customSlot = page.locator(".custom-slot");
  await expect(customSlot.getByText("First card", { exact: true })).toBeVisible();
  await expect(customSlot.getByText("Second card", { exact: true })).toBeVisible();

  const transition = page.waitForRequest((req) => {
    if (!req.url().endsWith("/v2/sdk/events")) return false;
    const body = req.postDataJSON();
    return (
      body.name === "transition" && body.blockId === block.id && body.propertyKey === "continue"
    );
  });
  await customSlot.getByRole("button", { name: "Continue" }).click();
  await transition;
  await expect(customSlot.getByText("First card", { exact: true })).toBeHidden();
  await expect(customSlot.getByText("Second card", { exact: true })).toBeVisible();
});

test("react - should move through a tour in a custom slot", async ({ page }) => {
  await mockBlocksEndpoint(page, [
    getTour({
      tourBlocks: ["Step one", "Step two"].map((title) =>
        getTourStep({ ...slot, componentType: "BasicsV2Card", data: { title, body: "" } }),
      ),
    }),
  ]);
  await page.goto(URL_WITH_CUSTOM_SLOT);

  const customSlot = page.locator(".custom-slot");
  const stepOne = customSlot.getByText("Step one", { exact: true });
  const stepTwo = customSlot.getByText("Step two", { exact: true });
  await expect(stepOne).toBeVisible();

  await customSlot.getByRole("button", { name: "Continue" }).click();
  await expect(stepTwo).toBeVisible();
  await expect(stepOne).toBeHidden();

  await customSlot.getByRole("button", { name: "Previous" }).click();
  await expect(stepOne).toBeVisible();
  await expect(stepTwo).toBeHidden();

  await customSlot.getByRole("button", { name: "Continue" }).click();
  await expect(stepTwo).toBeVisible();
  await customSlot.getByRole("button", { name: "Continue" }).click();
  await expect(stepTwo).toBeHidden();
});

test("react - should submit a survey in a custom slot", async ({ page }) => {
  const block = getSurvey(
    [
      {
        id: "question-1",
        type: "freeform",
        title: "How was it?",
        description: "",
        optional: false,
      },
    ],
    { ...slot, data: { submitButtonLabel: "Send", autoCloseAfterSubmit: true } },
  );
  await mockBlocksEndpoint(page, [block]);
  await page.goto(URL_WITH_CUSTOM_SLOT);

  const customSlot = page.locator(".custom-slot");
  await expect(customSlot.getByText("How was it?", { exact: true })).toBeVisible();
  await customSlot.getByRole("textbox").fill("Great");

  const submit = page.waitForRequest(
    (req) =>
      req.url().endsWith("/v2/sdk/survey") && req.postDataJSON().surveyId === block.survey?.id,
  );
  await customSlot.getByRole("button", { name: "Send" }).click();
  await submit;
  await expect(customSlot.getByText("How was it?", { exact: true })).toBeHidden();
});

test("react - should log a block without a registered component and render the others", async ({
  page,
}) => {
  await mockBlocksEndpoint(page, [
    getBlock({ ...slot, componentType: "UnknownComponent" }),
    getBlock({
      ...slot,
      componentType: "BasicsV2Card",
      data: { title: "Known card", body: "" },
    }),
  ]);
  const error = page.waitForEvent("console", (message) =>
    message.text().includes('Component not found for workflow block "UnknownComponent"'),
  );
  await page.goto(URL_WITH_CUSTOM_SLOT);
  expect((await error).type()).toBe("error");

  const customSlot = page.locator(".custom-slot");
  await expect(customSlot.getByText("Known card", { exact: true })).toBeVisible();
  await expect(customSlot.locator(":scope > *")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
});
