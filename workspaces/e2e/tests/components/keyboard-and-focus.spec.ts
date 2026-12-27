import type { Page } from "@playwright/test";
import {
  CHECKLIST,
  CHECKLIST_WIDGET,
  HINT,
  HOTSPOT,
  MODAL,
  getState,
  openState,
  SURVEY,
  TOOLTIP,
} from "../component-states";
import { expect, test } from "../fixtures";
import { waitForAnimations } from "../utils";

// Outside of every component, but on the overlay of the modal and the tooltip
const clickOutside = (page: Page) => page.mouse.click(5, page.viewportSize()!.height - 5);

const waitForExit = (page: Page, exitNode: string) =>
  page.waitForRequest(
    (request) =>
      request.url().endsWith("/v2/sdk/events") &&
      request.postDataJSON().name === "transition" &&
      request.postDataJSON().propertyKey === exitNode,
  );

/** Adds a field of the customer's page and puts the focus there */
const focusPage = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.id = "page-field";
    document.body.prepend(input);
    input.focus();
  });
  await expect(page.locator("#page-field")).toBeFocused();
};

const run = (packageName: "js" | "react") => {
  test.describe("modal", () => {
    test(`${packageName} - should take the focus and keep Tab inside`, async ({ page }) => {
      await openState(page, packageName, getState("modal, two buttons"));
      const dialog = page.getByRole("dialog", { name: "Title" });
      await expect(dialog).toBeFocused();
      await expect(dialog).toHaveAttribute("aria-modal", "true");

      await dialog.getByRole("button", { name: "Close" }).last().focus();
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("link", { name: "link" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(page.locator(".flows_basicsV2_modal_close")).toBeFocused();
    });
    for (const [name, close] of [
      ["Escape", (page: Page) => page.keyboard.press("Escape")],
      ["a click on the overlay", clickOutside],
    ] as const) {
      test(`${packageName} - should close with ${name}`, async ({ page }) => {
        await openState(page, packageName, getState("modal, two buttons"));
        const exit = waitForExit(page, "close");
        await close(page);
        await exit;
        await expect(page.locator(MODAL)).toHaveCount(0);
      });
      test(`${packageName} - shouldn't close with ${name} when it isn't dismissible`, async ({
        page,
      }) => {
        await openState(page, packageName, getState("modal, no buttons"));
        await close(page);
        await expect(page.locator(MODAL)).toBeVisible();
        await expect(page.getByRole("dialog")).not.toHaveAttribute("aria-modal");
      });
    }
    for (const [name, data, closeFirst] of [
      ["a string", { close: "alert(1)" }, false],
      ["a function that only sends an event", { f__exit_nodes: ["close"] }, true],
    ] as const) {
      test(`${packageName} - shouldn't block the page when close is ${name}`, async ({ page }) => {
        const state = getState("modal, no buttons");
        const blocks = state.blocks.map((block) => ({
          ...block,
          data: { ...block.data, dismissible: true, ...data },
          exitNodes: [],
        }));
        await openState(page, packageName, { ...state, blocks });
        const overlay = page.locator(".flows_basicsV2_modal_overlay");
        await expect(overlay).toHaveAttribute("data-dismissible", String(closeFirst));
        if (closeFirst) await clickOutside(page);
        await expect(overlay).toHaveAttribute("data-dismissible", "false");
        await page.evaluate(() => {
          document.querySelector("h1")!.addEventListener("click", () => {
            document.title = "clicked";
          });
        });
        await page.locator("h1").click({ position: { x: 5, y: 5 } });
        await expect(page).toHaveTitle("clicked");
      });
    }
    test(`${packageName} - shouldn't take the focus without an overlay`, async ({ page }) => {
      await openState(page, packageName, getState("modal, positions"));
      await expect(page.locator("body")).toBeFocused();
    });
  });

  test.describe("tooltip", () => {
    test(`${packageName} - should close with Escape`, async ({ page }) => {
      await openState(page, packageName, getState("tooltip, two buttons"));
      const exit = waitForExit(page, "close");
      await page.keyboard.press("Escape");
      await exit;
      await expect(page.locator(TOOLTIP)).toHaveCount(0);
    });
    test(`${packageName} - should close without an error in the console`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await openState(page, packageName, getState("tooltip, two buttons"));
      await page.locator(".flows_basicsV2_tooltip_close").click();
      await expect(page.locator(TOOLTIP)).toHaveCount(0);
      // An error of a late render would come with the next frame
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
      expect(errors).toEqual([]);
    });
    test(`${packageName} - should leave Escape to the page while the focus is there`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("tooltip, two buttons"));
      await focusPage(page);
      await page.keyboard.press("Escape");
      await expect(page.locator(TOOLTIP)).toBeVisible();
    });
  });

  test.describe("hint", () => {
    test(`${packageName} - should close with Escape and focus the hotspot`, async ({ page }) => {
      const state = getState("hint, two buttons");
      await openState(page, packageName, state);
      await state.steps![0]!.run(page);
      await page.getByRole("button", { name: "Continue" }).focus();
      await page.keyboard.press("Escape");
      await expect(page.locator(HINT)).toHaveCount(0);
      await expect(page.locator(HOTSPOT)).toBeFocused();
    });
    test(`${packageName} - should close with a click outside, not inside`, async ({ page }) => {
      const state = getState("hint, two buttons");
      await openState(page, packageName, state);
      await state.steps![0]!.run(page);
      await page.locator(HINT).getByText("Title").click();
      await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
      await clickOutside(page);
      await expect(page.locator(HINT)).toHaveCount(0);
      await expect(page.locator(HOTSPOT)).toBeVisible();
    });
  });

  test.describe("floating checklist", () => {
    test(`${packageName} - should close with Escape and focus the button`, async ({ page }) => {
      await openState(page, packageName, getState("checklist, items"));
      const item = page.getByRole("button", { name: "First item" });
      await item.focus();
      // The item clips a focus ring outside of the button
      await expect(item).toHaveCSS("outline-offset", "-2px");
      await page.keyboard.press("Escape");
      await expect(page.locator(CHECKLIST)).toHaveCount(0);
      await expect(page.locator(CHECKLIST_WIDGET)).toBeFocused();
    });
    test(`${packageName} - shouldn't take the focus when Escape closes it from outside`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("checklist, items"));
      await page.keyboard.press("Escape");
      await expect(page.locator(CHECKLIST)).toHaveCount(0);
      await expect(page.locator("body")).toBeFocused();
    });
    test(`${packageName} - should show the whole item after the viewport gets narrower`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("checklist, viewport gets narrower"));
      await page.getByRole("button", { name: "First item" }).click();
      await waitForAnimations(page);
      await page.setViewportSize({ width: 240, height: 720 });
      const content = page.locator(".flows_basicsV2_floating_checklist_item_content").first();
      await expect
        .poll(() => content.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBe(0);
    });
  });

  test.describe("survey popover", () => {
    test(`${packageName} - should close with Escape`, async ({ page }) => {
      await openState(page, packageName, getState("survey, freeform"));
      await page.locator("textarea").focus();
      const exit = waitForExit(page, "cancel");
      await page.keyboard.press("Escape");
      await exit;
      await expect(page.locator(SURVEY)).toHaveCount(0);
    });
    test(`${packageName} - should keep a typed answer on Escape`, async ({ page }) => {
      await openState(page, packageName, getState("survey, freeform"));
      await page.locator("textarea").fill("My answer");
      await page.keyboard.press("Escape");
      await expect(page.locator(SURVEY)).not.toHaveAttribute("data-closing");
      await expect(page.locator("textarea")).toHaveValue("My answer");
    });
    test(`${packageName} - shouldn't close with Escape when it isn't dismissible`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("survey, not dismissible"));
      await page.keyboard.press("Escape");
      await expect(page.locator(SURVEY)).not.toHaveAttribute("data-closing");
    });
    for (const [name, first, second] of [
      ["survey, single-choice", "First option", "Second option"],
      ["survey, rating", "0 out of 10", "1 out of 10"],
    ] as const) {
      test(`${packageName} - ${name} should move the focus with arrow keys`, async ({ page }) => {
        await openState(page, packageName, getState(name));
        const radio = (label: string) => page.getByRole("radio", { name: label, exact: true });
        await radio(first).focus();
        await page.keyboard.press("ArrowDown");
        await expect(radio(second)).toBeFocused();
        await expect(radio(second)).not.toBeChecked();
        await page.keyboard.press("Space");
        await expect(radio(second)).toBeChecked();
        await page.keyboard.press("ArrowUp");
        await expect(radio(first)).toBeFocused();
      });
    }
    test(`${packageName} - should show an empty field for the next question`, async ({ page }) => {
      await openState(page, packageName, getState("survey, questions of the same type"));
      await page.locator("textarea").fill("My answer");
      await page.locator(".flows_basicsV2_survey_popover_submit").click();
      await expect(page.getByText("Second text")).toBeVisible();
      await expect(page.locator("textarea")).toHaveValue("");
    });
  });
};

run("js");
run("react");
