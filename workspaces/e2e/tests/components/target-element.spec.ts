import type { Page } from "@playwright/test";
import {
  type ComponentState,
  HINT,
  HOTSPOT,
  getState,
  openState,
  TOOLTIP,
} from "../component-states";
import { expect, test } from "../fixtures";

const runStep = (page: Page, state: ComponentState, name: string) => {
  const step = state.steps?.find((item) => item.name === name);
  if (!step) throw new Error(`"${state.name}" has no step "${name}"`);
  return step.run(page);
};

/** Waits until the component is centered below its target element, which it can only touch */
const expectBelow = async (page: Page, component: string, target: string): Promise<void> => {
  await expect
    .poll(() =>
      page.evaluate(
        ([componentSelector, targetSelector]) => {
          const box = document.querySelector(componentSelector)!.getBoundingClientRect();
          const targetBox = document.querySelector(targetSelector)!.getBoundingClientRect();
          const gap = box.top - targetBox.bottom;
          const shift = box.left + box.width / 2 - (targetBox.left + targetBox.width / 2);
          return gap >= 0 && gap <= 12 && Math.abs(shift) <= 1 ? "below" : `${shift}, ${gap}`;
        },
        [component, target] as const,
      ),
    )
    .toBe("below");
};

const run = (packageName: "js" | "react") => {
  for (const [name, component] of [
    ["tooltip", TOOLTIP],
    ["hint", HOTSPOT],
  ] as const) {
    test(`${packageName} - tour ${name} should move to the target of every step`, async ({
      page,
    }) => {
      const state = getState(`tour ${name}, steps with different targets`);
      await openState(page, packageName, state);
      await expectBelow(page, component, "h1");
      for (const step of state.steps!) await step.run(page);
      await expectBelow(page, component, "h2");
      await expect(page.locator("h1")).not.toHaveAttribute(`data-flows-${name}-target`);
      await expect(page.locator("h2")).toHaveAttribute(`data-flows-${name}-target`);
    });
    test(`${packageName} - ${name} should follow a target that appears, moves and is replaced`, async ({
      page,
    }) => {
      const state = getState(`${name}, target appears later`);
      await openState(page, packageName, state);
      await expect(page.locator(component)).toHaveCount(0);
      for (const step of ["add the target", "move the target", "replace the target"]) {
        await runStep(page, state, step);
        await expectBelow(page, component, "#target");
      }
      await runStep(page, state, "remove the target");
      await expect(page.locator(component)).toHaveCount(0);
    });
  }

  test(`${packageName} - hint placement should move the hotspot and not the hint`, async ({
    page,
  }) => {
    const state = getState("hint, placements");
    const right = state.blocks.find(({ data }) => data.placement === "right")!;
    await openState(page, packageName, { ...state, blocks: [right] });
    const target = (await page.locator("h1").boundingBox())!;
    await expect
      .poll(async () => (await page.locator(HOTSPOT).boundingBox())!.x)
      .toBe(target.x + target.width);
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveAttribute("data-placement", "bottom");
    await expectBelow(page, HINT, HOTSPOT);
  });
};

run("js");
run("react");
