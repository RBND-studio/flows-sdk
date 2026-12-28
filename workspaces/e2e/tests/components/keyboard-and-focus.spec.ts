import type { TourStep } from "@flows/shared";
import type { Page } from "@playwright/test";
import { HINT, HOTSPOT, MODAL, getState, openState, TOOLTIP } from "../component-states";
import { expect, test } from "../fixtures";
import {
  getTour,
  getTourStep,
  gotoAndWaitForBlocks,
  mockBlocksEndpoint,
  waitForAnimations,
} from "../utils";

// Outside of every component
const clickOutside = (page: Page) => page.mouse.click(5, page.viewportSize()!.height - 5);

/** Opens a tour with a button of the page that has the focus. */
const openTourFromPage = async (
  page: Page,
  packageName: string,
  tourBlocks: TourStep[],
): Promise<void> => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
  await mockBlocksEndpoint(page, [
    getTour({ tour_trigger: [{ type: "click", value: "#start-tour" }], tourBlocks }),
  ]);
  await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.id = "start-tour";
    button.textContent = "Start tour";
    document.body.prepend(button);
  });
  await page.locator("#start-tour").press("Enter");
  await expect(page.getByRole("dialog", { name: "Step 1" })).toBeVisible();
};

const run = (packageName: "js" | "react") => {
  test.describe("tour modal", () => {
    test(`${packageName} - should take the focus on the first step with an overlay and give it back`, async ({
      page,
    }) => {
      await openTourFromPage(page, packageName, [
        getTourStep({ data: { title: "Step 1", body: "", hideOverlay: true } }),
        getTourStep({ data: { title: "Step 2", body: "", dismissible: true } }),
      ]);
      await expect(page.locator("#start-tour")).toBeFocused();
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Step 2" })).toBeFocused();
      await page.getByRole("button", { name: "Close" }).click();
      await expect(page.locator("#start-tour")).toBeFocused();
    });
    test(`${packageName} - should keep the focus when a step has other buttons`, async ({
      page,
    }) => {
      await openTourFromPage(page, packageName, [
        getTourStep({ data: { title: "Step 1", body: "" } }),
        getTourStep({ data: { title: "Step 2", body: "", dismissible: true }, propertyMeta: [] }),
      ]);
      await expect(page.getByRole("dialog", { name: "Step 1" })).toBeFocused();
      await page.getByText("Continue", { exact: true }).press("Enter");
      await expect(page.getByRole("dialog", { name: "Step 2" })).toBeFocused();
      await page.getByRole("button", { name: "Close" }).click();
      await expect(page.locator("#start-tour")).toBeFocused();
    });
  });

  test.describe("modal", () => {
    test(`${packageName} - should take the focus`, async ({ page }) => {
      await openState(page, packageName, getState("modal, two buttons"));
      await expect(page.getByRole("dialog", { name: "Title" })).toBeFocused();
    });
    test(`${packageName} - should let clicks through the overlay`, async ({ page }) => {
      await openState(page, packageName, getState("modal, two buttons"));
      await expect(page.locator(".flows_basicsV2_modal_overlay")).toBeVisible();
      await page.evaluate(() => {
        document.querySelector("h1")!.addEventListener("click", () => {
          document.title = "clicked";
        });
      });
      await page.locator("h1").click({ position: { x: 5, y: 5 } });
      await expect(page).toHaveTitle("clicked");
      await expect(page.locator(MODAL)).toBeVisible();
    });
    test(`${packageName} - should close with a click on an overlay that takes clicks`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("modal, two buttons"));
      await page.locator(".flows_basicsV2_modal_overlay").evaluate((overlay: HTMLElement) => {
        overlay.style.pointerEvents = "auto";
      });
      await clickOutside(page);
      await expect(page.locator(MODAL)).toHaveCount(0);
    });
    test(`${packageName} - shouldn't take the focus without an overlay`, async ({ page }) => {
      await openState(page, packageName, getState("modal, positions"));
      await expect(page.locator("body")).toBeFocused();
    });
  });

  test.describe("tooltip", () => {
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
  });

  test.describe("hint", () => {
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
    test(`${packageName} - shouldn't cut off the focus ring of an item`, async ({ page }) => {
      await openState(page, packageName, getState("checklist, items"));
      const item = page.getByRole("button", { name: "First item" });
      await item.focus();
      // The item clips a focus ring outside of the button
      await expect(item).toHaveCSS("outline-offset", "-2px");
    });
    test(`${packageName} - should fit an item to its content when the viewport changes`, async ({
      page,
    }) => {
      await openState(page, packageName, getState("checklist, viewport gets narrower"));
      await page.getByRole("button", { name: "First item" }).click();
      await waitForAnimations(page);
      const viewport = page.viewportSize()!;
      const content = page.locator(".flows_basicsV2_floating_checklist_item_content").first();
      const getHeight = () => content.evaluate((element) => element.clientHeight);
      const height = await getHeight();
      await page.setViewportSize({ width: 240, height: 720 });
      await expect.poll(getHeight).toBeGreaterThan(height);
      await expect
        .poll(() => content.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBe(0);
      await page.setViewportSize(viewport);
      await expect.poll(getHeight).toBe(height);
    });
  });

  test.describe("survey popover", () => {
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
