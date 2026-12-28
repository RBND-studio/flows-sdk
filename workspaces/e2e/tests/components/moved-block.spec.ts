import type { Block, BlockUpdatesPayload } from "@flows/shared";
import type { Page, WebSocketRoute } from "@playwright/test";
import {
  CHECKLIST,
  CHECKLIST_WIDGET,
  type ComponentState,
  getState,
  HINT,
  HOTSPOT,
  MODAL,
  openState,
  TOOLTIP,
} from "../component-states";
import { expect, test } from "../fixtures";
import { getBlock, waitForAnimations } from "../utils";

/** A live update puts the block at the end of the list, so its element moves behind this one. */
const otherBlock = getBlock({
  data: { title: "Other block", body: "", hideOverlay: true, position: "bottom-left" },
});

const openWithOtherBlock = async (
  page: Page,
  packageName: "js" | "react",
  state: ComponentState,
): Promise<(data: Block["data"]) => Promise<void>> => {
  let ws: WebSocketRoute | undefined;
  const [block] = state.blocks;
  await openState(page, packageName, { ...state, blocks: [block!, otherBlock] }, (route) => {
    ws = route;
  });
  await expect(page.getByText("Other block")).toBeVisible();
  await expect.poll(() => ws).toBeDefined();
  return async (data) => {
    const payload: BlockUpdatesPayload = {
      exitedBlockIds: [],
      updatedBlocks: [{ ...block!, data: { ...block!.data, ...data } }],
    };
    ws!.send(JSON.stringify(payload));
    await expect(page.getByText(String(data.title))).toBeVisible();
  };
};

/** Clicks and moves all blocks to another place in the page before anything else can happen. */
const clickAndMoveBlocks = (page: Page, selector: string): Promise<void> =>
  page.evaluate((clickSelector) => {
    document.querySelector<HTMLElement>(clickSelector)!.click();
    document.body.append(document.querySelector("flows-floating-blocks, #root")!);
  }, selector);

const run = (packageName: "js" | "react") => {
  test(`${packageName} - moved tooltip shouldn't scroll back to its target`, async ({ page }) => {
    const update = await openWithOtherBlock(
      page,
      packageName,
      getState("tooltip, scrolls to the target"),
    );
    await waitForAnimations(page);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      Element.prototype.scrollIntoView = () => {
        document.title = "scrolled";
      };
      document.title = "not scrolled";
    });
    await update({ title: "New title" });
    await expect(page).toHaveTitle("not scrolled");

    await page.evaluate(() => {
      window.scrollTo(0, document.querySelector("h1")!.offsetTop - 300);
    });
    await expect(page.locator("h1")).toHaveAttribute("data-flows-tooltip-target");
    await expect
      .poll(async () => {
        const target = (await page.locator("h1").boundingBox())!;
        const tooltip = (await page.locator(TOOLTIP).boundingBox())!;
        const gap = tooltip.y - (target.y + target.height);
        return gap >= 0 && gap <= 12 ? "below the target" : gap;
      })
      .toBe("below the target");
  });

  test(`${packageName} - tooltip that is moved before it opens should still open`, async ({
    page,
  }) => {
    const state = getState("tooltip, scrolls to the target");
    const [block] = state.blocks;
    await openState(page, packageName, {
      ...state,
      blocks: [{ ...block!, data: { ...block!.data, targetElement: "#target" } }],
      pageCss: "",
      visible: "h1",
    });
    await page.evaluate(() => {
      const target = document.createElement("p");
      target.id = "target";
      target.textContent = "Target";
      target.hidden = true;
      document.body.prepend(target);
    });
    await expect(page.locator("#target")).toHaveAttribute("data-flows-tooltip-target");
    await clickAndMoveBlocks(page, "body");
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>("#target")!.hidden = false;
    });
    await expect(page.locator(TOOLTIP)).toBeVisible();
  });

  test(`${packageName} - moved modal should keep the focus`, async ({ page }) => {
    const update = await openWithOtherBlock(page, packageName, getState("modal, two buttons"));
    await expect(page.locator(MODAL).first()).toBeFocused();
    await update({ title: "New title" });
    await expect(page.getByRole("dialog", { name: "New title" })).toBeFocused();
  });

  test(`${packageName} - moved modal should keep the focus on its button`, async ({ page }) => {
    const update = await openWithOtherBlock(page, packageName, getState("modal, two buttons"));
    const button = page.getByRole("button", { name: "Continue" });
    await button.focus();
    await update({ title: "New title" });
    await expect(button).toBeFocused();
  });

  test(`${packageName} - moved modal shouldn't take the focus from the page`, async ({ page }) => {
    const update = await openWithOtherBlock(page, packageName, getState("modal, two buttons"));
    await expect(page.locator(MODAL).first()).toBeFocused();
    await page.evaluate(() => {
      const input = document.createElement("input");
      document.body.prepend(input);
      input.focus();
    });
    await update({ title: "New title" });
    await expect(page.locator("input")).toBeFocused();
  });

  test(`${packageName} - hint that is moved while it closes should close`, async ({ page }) => {
    const state = getState("hint, two buttons");
    await openState(page, packageName, state);
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
    await clickAndMoveBlocks(page, "body");
    await expect(page.locator(HINT)).toHaveCount(0);
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
  });

  test(`${packageName} - checklist that is moved while it closes should close`, async ({
    page,
  }) => {
    await openState(page, packageName, getState("checklist, items"));
    await clickAndMoveBlocks(page, CHECKLIST_WIDGET);
    await expect(page.locator(CHECKLIST)).toHaveCount(0);
    await page.locator(CHECKLIST_WIDGET).click();
    await expect(page.locator(CHECKLIST)).toHaveAttribute("data-open", "true");
  });
};

run("js");
run("react");
