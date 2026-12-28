import type { TourStep } from "@flows/shared";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { getTour, getTourStep, mockBlocksEndpoint, waitForAnimations } from "../utils";

declare global {
  interface Window {
    /**
     * Opacity of the overlay in every frame, `null` without an overlay and 0 when the overlay is so
     * far away that its dark area doesn't reach the window.
     */
    overlayFrames: (number | null)[];
  }
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getModalStep = (title: string, data: TourStep["data"] = {}): TourStep =>
  getTourStep({ data: { title, body: "Body", ...data } });
const getTooltipStep = (title: string, data: TourStep["data"] = {}): TourStep =>
  getTourStep({
    componentType: "BasicsV2Tooltip",
    data: { title, body: "Body", targetElement: "h1", ...data },
  });

const recordOverlay = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    window.overlayFrames = [];
    const record = (): void => {
      const overlay = document.querySelector(
        ".flows_basicsV2_modal_overlay, .flows_basicsV2_tooltip_overlay",
      );
      const isInReach = overlay && overlay.getBoundingClientRect().top - 9999 < 0;
      const opacity = overlay && Number(getComputedStyle(overlay).opacity);
      window.overlayFrames.push(isInReach === false ? 0 : opacity);
      requestAnimationFrame(record);
    };
    record();
  });
};
const getOverlayFrames = (page: Page): Promise<(number | null)[]> =>
  page.evaluate(() => window.overlayFrames);

const addTargets = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const farTarget = document.createElement("p");
    farTarget.id = "far-target";
    farTarget.textContent = "Far target";
    farTarget.style.margin = "20000px 0";
    const hiddenTarget = document.createElement("p");
    hiddenTarget.id = "hidden-target";
    hiddenTarget.hidden = true;
    document.body.append(farTarget, hiddenTarget);
  });
};

const openTour = async (page: Page, packageName: string, tourBlocks: TourStep[]): Promise<void> => {
  await mockBlocksEndpoint(page, [getTour({ tourBlocks })]);
  await page.goto(`/${packageName}.html`);
  await addTargets(page);
  await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
  await waitForAnimations(page);
  await recordOverlay(page);
};
const goToStep = async (page: Page, title: string): Promise<void> => {
  await page.getByText("Continue", { exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await waitForAnimations(page);
};

const run = (packageName: string) => {
  test(`${packageName} - should keep the page dark between a modal and a tooltip`, async ({
    page,
  }) => {
    await openTour(page, packageName, [
      getModalStep("Step 1"),
      getTooltipStep("Step 2"),
      getModalStep("Step 3"),
    ]);
    await goToStep(page, "Step 2");
    await goToStep(page, "Step 3");
    expect(new Set(await getOverlayFrames(page))).toEqual(new Set([1]));
  });

  for (const [name, firstStep] of [
    ["modal", getModalStep("Step 1")],
    ["tooltip", getTooltipStep("Step 1")],
  ] as const) {
    test(`${packageName} - should keep the page dark while it scrolls from a ${name} to a tooltip`, async ({
      page,
    }) => {
      await openTour(page, packageName, [
        firstStep,
        getTooltipStep("Step 2", { targetElement: "#far-target", scrollPosition: "center" }),
      ]);
      await goToStep(page, "Step 2");
      expect(new Set(await getOverlayFrames(page))).toEqual(new Set([1]));

      const target = page.locator("#far-target");
      await expect(target).toBeInViewport();
      await expect(async () => {
        expect(await page.locator(".flows_basicsV2_tooltip_overlay").boundingBox()).toEqual(
          await target.boundingBox(),
        );
      }).toPass();
    });
  }

  test(`${packageName} - shouldn't keep the page dark when the target can't be shown`, async ({
    page,
  }) => {
    await openTour(page, packageName, [
      getModalStep("Step 1"),
      getTooltipStep("Step 2", { targetElement: "#hidden-target", scrollPosition: "center" }),
    ]);
    await page.getByText("Continue", { exact: true }).click();
    await expect.poll(async () => (await getOverlayFrames(page)).at(-1)).toBe(null);
    await expect(page.getByText("Step 2", { exact: true })).toBeHidden();
  });

  test(`${packageName} - should fade in the overlay when the page was bright before`, async ({
    page,
  }) => {
    await openTour(page, packageName, [
      getModalStep("Step 1", { hideOverlay: true }),
      getTooltipStep("Step 2"),
    ]);
    await goToStep(page, "Step 2");
    const frames = (await getOverlayFrames(page)).filter((opacity) => opacity !== null);
    expect(Math.min(...frames)).toBeLessThan(1);
    expect(frames.at(-1)).toBe(1);
  });
};

run("js");
run("react");
