import type { Block } from "@flows/shared";
import { expect, test } from "../fixtures";
import { randomUUID } from "crypto";
import { mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getBlock = (): Block => ({
  id: randomUUID(),
  blockStateId: randomUUID(),
  workflowId: randomUUID(),
  type: "survey",
  componentType: "BasicsV2SurveyPopover",
  data: {},
  exitNodes: ["complete", "cancel"],
  slottable: false,
  survey: {
    id: randomUUID(),
    questions: [
      {
        id: randomUUID(),
        type: "rating",
        title: "How would you rate your experience?",
        description: "",
        optional: false,
      },
    ],
  },
});

const run = (packageName: string) => {
  test(`${packageName} - should show branding with free org`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getBlock()], { free_org: true });
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows_basicsV2_survey_popover_branding")).toBeVisible();
    await mockBlocksEndpoint(page, [getBlock()], { free_org: false });
    await page.goto(`/${packageName}.html`);
    // Wait for the survey to render, otherwise toBeHidden() passes before it appears
    await expect(
      page.getByText("How would you rate your experience?", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".flows_basicsV2_survey_popover_branding")).toBeHidden();
  });
};

// Block data can hold strings in place of the exit node callbacks, and setTimeout runs a string as
// code
const runStringCallbacks = (packageName: string) => {
  const getStringCallbackBlock = (): Block => ({
    ...getBlock(),
    data: { dismissible: true, cancel: "alert('cancel')", complete: "alert('complete')" },
    exitNodes: [],
    survey: {
      id: randomUUID(),
      questions: [
        {
          id: randomUUID(),
          type: "freeform",
          title: "Anything to add?",
          description: "",
          optional: true,
        },
      ],
    },
  });

  for (const [callback, button] of [
    ["cancel", ".flows_basicsV2_survey_popover_close"],
    ["complete", ".flows_basicsV2_survey_popover_submit"],
  ] as const) {
    test(`${packageName} - shouldn't run a string ${callback} as code`, async ({ page }) => {
      const dialogs: string[] = [];
      page.on("dialog", (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
      });
      await page.route("**/v2/sdk/survey", (route) => route.fulfill({ json: {} }));
      await mockBlocksEndpoint(page, [getStringCallbackBlock()]);
      await page.goto(`/${packageName}.html`);

      await page.locator(button).click();
      await expect(page.locator(".flows_basicsV2_survey_popover")).toHaveAttribute(
        "data-closing",
        "true",
      );
      // Longer than the close animation, after which the callback is called
      await page.waitForTimeout(500);
      expect(dialogs).toEqual([]);
    });
  }
};

run("react");
run("js");
runStringCallbacks("react");
runStringCallbacks("js");
