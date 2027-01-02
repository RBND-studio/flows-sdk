import type { Block, BlockUpdatesPayload, PropertyMeta, TourStep } from "@flows/shared";
import type { Page, WebSocketRoute } from "@playwright/test";
import { HINT, HOTSPOT, MODAL, TOOLTIP } from "../component-states";
import { expect, test } from "../fixtures";
import {
  getBlock,
  getTour,
  getTourStep,
  getWaitStep,
  gotoAndWaitForBlocks,
  mockBlocksEndpoint,
  waitForAnimations,
} from "../utils";

declare global {
  interface Window {
    /** Presses that the listeners of the page get. */
    pagePresses: string[];
    getScroll: () => { main: number; sidebar: number; page: number };
    /** Frames in which the page looks blocked but isn't, or the other way around. */
    wrongFrames: string[];
  }
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const OVERLAY = ".flows_basicsV2_modal_overlay, .flows_basicsV2_tooltip_overlay";
/** On the page, away from the target and every component */
const OUTSIDE = { x: 100, y: 500 };
const TARGET = { top: 200, left: 600, width: 200, height: 100 };

type Data = Block["data"];
const getTooltip = (data: Data = {}, block: Partial<Block> = {}): Block =>
  getBlock({
    componentType: "BasicsV2Tooltip",
    exitNodes: ["close"],
    data: { title: "Title", body: "", targetElement: "#target", dismissible: true, ...data },
    ...block,
  });
const getModal = (data: Data = {}, block: Partial<Block> = {}): Block =>
  getBlock({
    exitNodes: ["close"],
    data: { title: "Title", body: "", dismissible: true, ...data },
    ...block,
  });
const getTooltipStep = (data: TourStep["data"], step: Partial<TourStep> = {}): TourStep =>
  getTourStep({
    componentType: "BasicsV2Tooltip",
    data: { title: "Title", body: "", targetElement: "#target", ...data },
    ...step,
  });

const COMPONENTS = [
  ["modal", MODAL, getModal],
  ["tooltip", TOOLTIP, getTooltip],
  [
    "tour modal",
    MODAL,
    (data: Data = {}, step: Partial<TourStep> = {}) =>
      getTour({
        tourBlocks: [getTourStep({ data: { title: "Title", body: "", ...data }, ...step })],
      }),
  ],
  [
    "tour tooltip",
    TOOLTIP,
    (data: Data = {}, step: Partial<TourStep> = {}) =>
      getTour({ tourBlocks: [getTooltipStep({ ...data }, step)] }),
  ],
] as const;

const button = (value: { url?: string; exitNode?: string }): PropertyMeta => ({
  type: "action",
  key: "primaryButton",
  value: { label: "Button", ...value },
});

/** Adds a target element with a text field and a draggable handle to a page that can scroll. */
const openPage = async (page: Page, packageName: string, blocks: Block[]): Promise<void> => {
  await mockBlocksEndpoint(page, blocks);
  await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  await page.evaluate(({ top, left, width, height }) => {
    const add = (tag: string, id: string, parent: HTMLElement = document.body): HTMLElement => {
      const element = document.createElement(tag);
      element.id = id;
      return parent.appendChild(element);
    };
    const target = add("div", "target");
    target.style.position = "absolute";
    target.style.top = `${top}px`;
    target.style.left = `${left}px`;
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;
    add("input", "field", target).style.width = "100px";
    add("button", "handle", target).textContent = "Drag";
    add("div", "space").style.height = "3000px";

    window.pagePresses = [];
    for (const type of ["pointerdown", "mousedown", "touchstart", "touchend", "click"])
      for (const capture of [true, false])
        document.addEventListener(type, () => window.pagePresses.push(type), capture);
  }, TARGET);
};
/** Opens the page and returns a function that sends a live update of a block. */
const openPageWithUpdates = async (
  page: Page,
  packageName: string,
  blocks: Block[],
): Promise<(block: Block) => void> => {
  let ws: WebSocketRoute | undefined;
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    (route) => {
      ws = route;
    },
  );
  await openPage(page, packageName, blocks);
  await expect.poll(() => ws).toBeDefined();
  return (block) => {
    const payload: BlockUpdatesPayload = { exitedBlockIds: [], updatedBlocks: [block] };
    ws!.send(JSON.stringify(payload));
  };
};
const getPresses = (page: Page): Promise<string[]> => page.evaluate(() => window.pagePresses);
/** Whether the page gets a click at this point. */
const isBlocked = (page: Page, x: number, y: number): Promise<boolean> =>
  page.evaluate(
    ([pointX, pointY, overlay]) =>
      Boolean(document.elementFromPoint(pointX, pointY)?.closest(overlay)),
    [x, y, OVERLAY] as const,
  );
const isPageBlocked = (page: Page): Promise<boolean> => isBlocked(page, OUTSIDE.x, OUTSIDE.y);

/** Turns the page into an app with a sidebar and a main area that scroll, and returns their position. */
const addScrollAreas = async (page: Page, isShadow: boolean) => {
  await page.evaluate((inShadow) => {
    document.querySelector("#space")!.remove();
    const host = document.createElement("div");
    document.body.append(host);
    const root = inShadow ? host.attachShadow({ mode: "open" }) : host;
    for (const [id, left, width] of [
      ["sidebar", 0, 300],
      ["main", 300, 980],
    ] as const) {
      const scroller = document.createElement("div");
      scroller.id = id;
      scroller.style.position = "fixed";
      scroller.style.inset = `0 auto 0 ${left}px`;
      scroller.style.width = `${width}px`;
      scroller.style.overflow = "auto";
      const content = document.createElement("div");
      content.style.height = "3000px";
      scroller.append(content);
      root.append(scroller);
    }
    window.getScroll = () => {
      const get = (id: string) => Math.round(root.querySelector(`#${id}`)!.scrollTop);
      return { main: get("main"), sidebar: get("sidebar"), page: window.scrollY };
    };
  }, isShadow);
  return () => page.evaluate(() => window.getScroll());
};

const MENU_CLOSINGS = {
  "goes away when a press starts": {
    types: ["pointerdown", "mousedown", "touchstart", "focusin"],
    isRemoved: true,
  },
  "is hidden when a press starts": {
    types: ["pointerdown", "mousedown", "touchstart", "focusin"],
    isRemoved: false,
  },
  "goes away with a click": { types: ["click"], isRemoved: true },
};
type MenuClosing = keyof typeof MENU_CLOSINGS;

/** A menu that closes like the ones of popular libraries, when it notices a press or focus outside. */
const addMenu = (
  page: Page,
  closing: MenuClosing = "goes away when a press starts",
): Promise<void> =>
  page.evaluate(({ types, isRemoved }) => {
    const button = document.createElement("button");
    button.id = "menu-button";
    button.textContent = "Open menu";
    document.body.prepend(button);

    button.addEventListener("click", () => {
      const menu = document.createElement("div");
      menu.id = "menu";
      // Takes the focus in WebKit, where a click on a button doesn't move the focus to it
      menu.tabIndex = -1;
      menu.style.position = "absolute";
      menu.style.top = "300px";
      menu.style.left = "300px";
      const item = document.createElement("button");
      item.textContent = "Menu item";
      menu.append(item);
      document.body.append(menu);
      item.focus();

      const listeners = new AbortController();
      const close = (): void => {
        listeners.abort();
        if (isRemoved) menu.remove();
        else menu.hidden = true;
      };
      const closeOutside = ({ target }: Event): void => {
        if (!menu.contains(target as Node)) close();
      };
      // Not for the click that opens the menu
      setTimeout(() => {
        for (const type of types)
          for (const capture of [true, false])
            document.addEventListener(type, closeOutside, { capture, signal: listeners.signal });
      });
      if (types.includes("focusin"))
        menu.addEventListener("focusout", ({ relatedTarget }) => {
          if (!menu.contains(relatedTarget as Node)) close();
        });
      item.addEventListener("click", () => {
        document.title = "picked";
        close();
      });
    });
  }, MENU_CLOSINGS[closing]);
/** Opens the menu and waits for the tooltip that points at it. */
const openMenu = async (page: Page, title: string): Promise<void> => {
  await page.locator("#menu-button").click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await waitForAnimations(page);
};
/** A tour that starts at the second step, which points at the menu. */
const getMenuTour = (): Block =>
  getTour({
    tourBlocks: [
      getTooltipStep({ title: "Step 1" }),
      getTooltipStep({ title: "Step 2", targetElement: "#menu", dismissible: true }),
      getTooltipStep({ title: "Step 3" }),
      getTooltipStep({ title: "Step 4" }),
    ],
    currentTourIndex: 1,
  });
/** Longer than a few frames, like a press of a user. */
const PRESS = { delay: 100 };

const run = (packageName: string) => {
  for (const [name, selector, getComponent] of COMPONENTS) {
    const isTour = name.startsWith("tour");
    for (const dismissible of [true, false]) {
      test(`${packageName} - ${name} should block the page, dismissible: ${dismissible}`, async ({
        page,
      }) => {
        const propertyMeta = [button({ exitNode: isTour ? "continue" : "close" })];
        await openPage(page, packageName, [getComponent({ dismissible }, { propertyMeta })]);
        await expect(page.locator(selector)).toBeVisible();
        await page.locator("#field").focus();
        await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
        expect(await getPresses(page)).toEqual([]);
        await expect(page.locator(selector)).toBeVisible();
        await expect(page.locator("#field")).toBeFocused();
      });
    }

    for (const [exit, dismissible, propertyMeta, isBlocking] of [
      ["only a close button", true, [], true],
      ["nothing to click", false, [], false],
      ["only a link", false, [button({ url: "https://example.com" })], false],
      isTour
        ? [
            "only a button to go back from the first step",
            false,
            [button({ exitNode: "previous" })],
            false,
          ]
        : [
            "only a button that starts another block",
            false,
            [button({ exitNode: "other" })],
            false,
          ],
    ] satisfies [string, boolean, PropertyMeta[], boolean][]) {
      test(`${packageName} - ${name} with ${exit} ${isBlocking ? "should" : "shouldn't"} block the page`, async ({
        page,
      }) => {
        await openPage(page, packageName, [getComponent({ dismissible }, { propertyMeta })]);
        await expect(page.locator(selector)).toBeVisible();
        await expect(page.locator(OVERLAY)).toBeVisible();
        await waitForAnimations(page);
        await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
        if (isBlocking) expect(await getPresses(page)).toEqual([]);
        else expect(await getPresses(page)).toContain("click");
        await expect(page.locator(selector)).toBeVisible();
      });
    }

    test(`${packageName} - ${name} shouldn't block the page without an overlay`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getComponent({ dismissible: true, hideOverlay: true })]);
      await expect(page.locator(selector)).toBeVisible();
      await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
      expect(await getPresses(page)).toContain("click");
      await expect(page.locator(selector)).toBeVisible();
    });
  }

  for (const [wait, isBlocking] of [
    [{ interaction: "click", element: "#target" }, true],
    [{ interaction: "dom-element", element: "#missing" }, true],
    [{ interaction: "delay", ms: 60_000 }, true],
    [{ interaction: null }, false],
    [{ interaction: "click", element: "" }, false],
    [{ interaction: "click", element: "<invalid>" }, false],
    [{ interaction: "delay", ms: null }, false],
  ] as const) {
    test(`${packageName} - tooltip of a step with the wait ${JSON.stringify(wait)} ${isBlocking ? "should" : "shouldn't"} block the page`, async ({
      page,
    }) => {
      const step = { propertyMeta: [], tourWait: wait };
      await openPage(page, packageName, [getTour({ tourBlocks: [getTooltipStep({}, step)] })]);
      await expect(page.locator(TOOLTIP)).toBeVisible();
      await waitForAnimations(page);
      expect(await isPageBlocked(page)).toBe(isBlocking);
    });
  }

  test(`${packageName} - modal of a step that waits shouldn't block what it waits for`, async ({
    page,
  }) => {
    const tourWait = { interaction: "click", element: "#target" } as const;
    await openPage(page, packageName, [
      getTour({
        tourBlocks: [
          getTourStep({ data: { title: "Step 1", body: "" }, propertyMeta: [], tourWait }),
          getTourStep({ data: { title: "Step 2", body: "" } }),
        ],
      }),
    ]);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.mouse.click(TARGET.left + 190, TARGET.top + 90);
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
  });

  for (const [name, selector, getComponent] of COMPONENTS.slice(0, 2)) {
    test(`${packageName} - ${name} should block the page once a live update adds a way to leave it`, async ({
      page,
    }) => {
      const block = getComponent({ dismissible: false });
      const update = await openPageWithUpdates(page, packageName, [block]);
      await expect(page.locator(selector)).toBeVisible();
      await waitForAnimations(page);
      expect(await isPageBlocked(page)).toBe(false);
      update({ ...block, data: { ...block.data, dismissible: true } });
      await expect.poll(() => isPageBlocked(page)).toBe(true);
      update(block);
      await expect.poll(() => isPageBlocked(page)).toBe(false);
    });

    test(`${packageName} - nothing should block the page below a ${name} without a way to leave it`, async ({
      page,
    }) => {
      await openPage(page, packageName, [
        getModal({ title: "First" }),
        getComponent({ dismissible: false }),
      ]);
      await expect(page.getByText("First", { exact: true })).toBeAttached();
      await expect(page.getByText("Title", { exact: true })).toBeVisible();
      await waitForAnimations(page);
      expect(await isPageBlocked(page)).toBe(false);
      await page.keyboard.press("Escape");
      await expect(page.getByText("First", { exact: true })).toHaveCount(0);
      await expect(page.getByText("Title", { exact: true })).toBeVisible();
      expect(await isPageBlocked(page)).toBe(false);
    });
  }

  test.describe("touch", () => {
    test.use({ hasTouch: true });
    test(`${packageName} - tap on a tooltip button should work when it closes the menu`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getMenuTour()]);
      await addMenu(page);
      await openMenu(page, "Step 2");
      const button = (await page.getByText("Continue", { exact: true }).boundingBox())!;
      await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
      await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
      await expect(page.locator("#menu")).toHaveCount(0);
    });

    test(`${packageName} - should let a finger scroll an element of the page`, async ({ page }) => {
      await openPage(page, packageName, [getTooltip()]);
      await expect(page.locator(TOOLTIP)).toBeVisible();
      const getScroll = await addScrollAreas(page, false);
      const swipe = (x: number, from: number, to: number, fingers = 1) =>
        page.evaluate(
          ([pointX, start, end, count]) => {
            const target = document.elementFromPoint(pointX, start)!;
            const send = (type: string, y: number) => {
              const touches = Array.from({ length: count }, (_, identifier) => ({
                identifier,
                target,
                clientX: pointX + identifier * 50,
                clientY: y,
              }));
              const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
              Object.assign(event, { touches, changedTouches: touches });
              target.dispatchEvent(event);
              return event.defaultPrevented;
            };
            send("touchstart", start);
            const isHandled = [0.25, 0.5, 0.75, 1].map((part) =>
              send("touchmove", start + (end - start) * part),
            );
            send("touchend", end);
            return isHandled;
          },
          [x, from, to, fingers] as const,
        );
      expect(await swipe(600, 600, 200)).toEqual([true, true, true, true]);
      expect(await getScroll()).toEqual({ main: 400, sidebar: 0, page: 0 });
      // At the end of the element, the swipe goes on with the page, which can't move here
      expect(await swipe(1000, 100, 900)).toEqual([true, true, true, true]);
      expect(await getScroll()).toEqual({ main: 0, sidebar: 0, page: 0 });
      expect(await swipe(600, 600, 200)).toEqual([true, true, true, true]);
      // The same with a page that can move, unless the app locks it
      await page.evaluate(() => {
        const main = document.querySelector("#main")!;
        main.scrollTop = main.scrollHeight - main.clientHeight - 100;
        document.body.style.height = "3000px";
        document.documentElement.style.overflow = "hidden";
      });
      await swipe(600, 600, 200);
      expect((await getScroll()).page).toBe(0);
      await page.evaluate(() => {
        document.documentElement.style.overflow = "";
        document.querySelector("#main")!.scrollBy(0, -100);
      });
      await swipe(600, 600, 200);
      expect((await getScroll()).page).toBe(300);
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        document.querySelector("#main")!.scrollTop = 400;
      });
      // Pinching zooms the page
      expect(await swipe(600, 600, 200, 2)).toEqual([false, false, false, false]);
      // Nothing to scroll in this direction
      expect(await swipe(100, 200, 600)).toEqual([false, false, false, false]);
      expect(await getScroll()).toEqual({ main: 400, sidebar: 0, page: 0 });
    });

    test(`${packageName} - should block a tap on the page`, async ({ page }) => {
      await openPage(page, packageName, [getTooltip()]);
      await expect(page.locator(TOOLTIP)).toBeVisible();
      await page.touchscreen.tap(OUTSIDE.x, OUTSIDE.y);
      expect(await getPresses(page)).toEqual([]);
      await page.touchscreen.tap(TARGET.left + 150, TARGET.top + 80);
      expect(await getPresses(page)).toContain("touchstart");
    });
  });

  for (const padding of [undefined, "0", "20px"]) {
    test(`${packageName} - should leave the light area around the target free, padding: ${padding}`, async ({
      page,
    }) => {
      if (padding)
        await page.addInitScript((value) => {
          document.addEventListener("DOMContentLoaded", () => {
            document.documentElement.style.setProperty(
              "--flows-basicsV2-tooltip-overlayPadding",
              value,
            );
          });
        }, padding);
      await openPage(page, packageName, [getTooltip()]);
      await expect(page.locator(TOOLTIP)).toBeVisible();
      const { top, left, width, height } = TARGET;
      const middle = { x: left + width / 2, y: top + height / 2 };
      const getEdges = (distance: number): [number, number][] => [
        [left - distance, middle.y],
        [left + width + distance, middle.y],
        [middle.x, top - distance],
      ];
      const pixels = parseInt(padding ?? "4", 10);
      for (const [x, y] of getEdges(pixels - 1)) expect(await isBlocked(page, x, y)).toBe(false);
      for (const [x, y] of getEdges(pixels + 1)) expect(await isBlocked(page, x, y)).toBe(true);
    });
  }

  test(`${packageName} - shouldn't make the page larger inside a transformed element`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    const getSize = () =>
      page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]);
    const size = await getSize();
    await page.evaluate(() => {
      document.body.style.transform = "translate(0)";
    });
    expect(await getSize()).toEqual(size);
  });

  test(`${packageName} - should keep the target usable`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.locator("#field").click();
    await page.keyboard.type("Text");
    await expect(page.locator("#field")).toHaveValue("Text");
    await page.locator("#handle").hover();
    expect(await page.locator("#handle").evaluate((handle) => handle.matches(":hover"))).toBe(true);

    // Sliders and similar elements listen to the end of a drag in the whole document
    await page.evaluate(() => {
      document.querySelector("#handle")!.addEventListener("pointerdown", () => {
        for (const type of ["pointermove", "pointerup", "mouseup"])
          document.addEventListener(type, () => window.pagePresses.push(type), { once: true });
      });
    });
    await page.mouse.down();
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await page.mouse.up();
    expect(await getPresses(page)).toEqual(
      expect.arrayContaining(["pointermove", "pointerup", "mouseup"]),
    );
  });

  test(`${packageName} - should follow the target`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    const x = TARGET.left + 150;
    const y = TARGET.top + 80;
    expect(await isBlocked(page, x, y)).toBe(false);
    await page.evaluate(() => {
      window.scrollTo(0, 150);
    });
    await expect.poll(() => isBlocked(page, x, y)).toBe(true);
    expect(await isBlocked(page, x, y - 150)).toBe(false);
    await page.locator("#target").evaluate((target) => {
      target.style.left = "100px";
    });
    await expect.poll(() => isBlocked(page, x, y - 150)).toBe(true);
    expect(await isBlocked(page, 250, y - 150)).toBe(false);
  });

  test(`${packageName} - should free the page while the target is hidden or missing`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect.poll(() => isPageBlocked(page)).toBe(true);
    for (const isHidden of [true, false]) {
      await page.locator("#target").evaluate((target: HTMLElement, hidden) => {
        target.hidden = hidden;
      }, isHidden);
      await expect.poll(() => isPageBlocked(page)).toBe(!isHidden);
    }
    await page.locator("#target").evaluate((target) => {
      target.remove();
    });
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    expect(await isPageBlocked(page)).toBe(false);
  });

  test(`${packageName} - should block the page only while it's dark`, async ({ page }) => {
    await openPage(page, packageName, [
      getTour({
        tourBlocks: [
          getTourStep({ data: { title: "Step 1", body: "" } }),
          getTooltipStep({ title: "Step 2", targetElement: "#far", scrollPosition: "center" }),
          getTooltipStep({ title: "Step 3", scrollPosition: "center" }),
          getTooltipStep({ title: "Step 4", targetElement: "#missing" }),
        ],
      }),
    ]);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.evaluate((selector) => {
      const far = document.createElement("p");
      far.id = "far";
      far.textContent = "Far target";
      far.style.margin = "20000px 100px";
      document.body.append(far);

      window.wrongFrames = [];
      const check = (): void => {
        const overlay = document.querySelector(selector);
        const isDark = Boolean(overlay?.getClientRects().length);
        const element = document.elementFromPoint(1, window.innerHeight - 1);
        const isPageCovered = Boolean(element?.closest(selector));
        if (isDark !== isPageCovered)
          window.wrongFrames.push(`dark: ${isDark}, blocked: ${isPageCovered}`);
        requestAnimationFrame(check);
      };
      check();
    }, OVERLAY);
    for (const step of ["Step 2", "Step 3"]) {
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText(step, { exact: true })).toBeVisible();
      await waitForAnimations(page);
      expect(await isBlocked(page, 1, 700)).toBe(true);
    }
    await page.getByText("Continue", { exact: true }).click();
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    expect(await isBlocked(page, 1, 700)).toBe(false);
    expect(await page.evaluate(() => window.wrongFrames)).toEqual([]);
  });

  test(`${packageName} - top overlay should leave its target free from the ones below`, async ({
    page,
  }) => {
    await openPage(page, packageName, [
      getModal(),
      getTooltip({ targetElement: "h1" }),
      getTooltip(),
    ]);
    await expect(page.locator(TOOLTIP)).toHaveCount(2);
    const isTargetBlocked = (): Promise<boolean> =>
      isBlocked(page, TARGET.left + 150, TARGET.top + 80);
    await expect.poll(isTargetBlocked).toBe(false);
    expect(await isPageBlocked(page)).toBe(true);
    await page.getByRole("button", { name: "Close" }).last().click();
    await expect(page.locator(TOOLTIP)).toHaveCount(1);
    await expect.poll(isTargetBlocked).toBe(true);
    expect(await isPageBlocked(page)).toBe(true);
  });

  test(`${packageName} - live update should keep the target of the top tooltip free`, async ({
    page,
  }) => {
    const first = getTooltip();
    const second = getTooltip({ targetElement: "h1", title: "Second" });
    const update = await openPageWithUpdates(page, packageName, [first, second]);
    await expect(page.locator(TOOLTIP)).toHaveCount(2);
    const isTargetBlocked = (): Promise<boolean> =>
      isBlocked(page, TARGET.left + 150, TARGET.top + 80);
    await expect.poll(isTargetBlocked).toBe(true);
    // The updated block moves to the end, on top of the other one
    update({ ...first, data: { ...first.data, title: "Updated" } });
    await expect(page.getByText("Updated", { exact: true })).toBeVisible();
    await expect.poll(isTargetBlocked).toBe(false);
    expect(await isPageBlocked(page)).toBe(true);
  });

  test(`${packageName} - overlay that a live update turns on should block the page`, async ({
    page,
  }) => {
    const block = getTooltip({ hideOverlay: true });
    const update = await openPageWithUpdates(page, packageName, [block]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await waitForAnimations(page);
    expect(await isPageBlocked(page)).toBe(false);
    update({ ...block, data: { ...block.data, hideOverlay: false } });
    await expect.poll(() => isPageBlocked(page)).toBe(true);
    expect(await isBlocked(page, TARGET.left + 150, TARGET.top + 80)).toBe(false);
  });

  test(`${packageName} - tooltip should take clicks while the page turns them off`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.evaluate(() => {
      document.body.style.pointerEvents = "none";
    });
    expect(await isPageBlocked(page)).toBe(true);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
  });

  test(`${packageName} - should let the user scroll the page`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await page.mouse.wheel(0, 100);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  for (const [name, selector, getComponent] of COMPONENTS.slice(0, 2)) {
    for (const isShadow of [false, true]) {
      test(`${packageName} - ${name} should let the user scroll an element of the page, in a shadow root: ${isShadow}`, async ({
        page,
      }) => {
        await openPage(page, packageName, [getComponent()]);
        await expect(page.locator(selector)).toBeVisible();
        const getScroll = await addScrollAreas(page, isShadow);
        await page.mouse.move(600, 600);
        await page.mouse.wheel(0, 400);
        await expect.poll(getScroll).toEqual({ main: 400, sidebar: 0, page: 0 });
        await page.mouse.move(100, 500);
        await page.mouse.wheel(0, 300);
        await expect.poll(getScroll).toEqual({ main: 400, sidebar: 300, page: 0 });
        await page.mouse.wheel(0, -100);
        await expect.poll(getScroll).toEqual({ main: 400, sidebar: 200, page: 0 });
        await expect(page.locator(selector)).toBeVisible();
      });
    }
  }

  test(`${packageName} - should let the user scroll to a target in an element of the page`, async ({
    page,
  }) => {
    const step: Partial<TourStep> = {
      propertyMeta: [],
      tourWait: { interaction: "click", element: "#target" },
    };
    await openPage(page, packageName, [
      getTour({ tourBlocks: [getTooltipStep({}, step), getTooltipStep({ title: "Step 2" })] }),
    ]);
    await addScrollAreas(page, false);
    await page.locator("#target").evaluate((target) => {
      target.style.top = "2000px";
      document.querySelector("#main")!.append(target);
    });
    await expect(page.locator(TOOLTIP)).toBeAttached();
    await page.mouse.move(600, 300);
    for (let wheel = 0; wheel < 4; wheel++) await page.mouse.wheel(0, 400);
    await expect(page.locator("#target")).toBeInViewport();
    await page.locator("#target").click({ position: { x: 190, y: 90 } });
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
  });

  test(`${packageName} - should scroll each direction where it's possible`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    const getScroll = await addScrollAreas(page, false);
    await page.evaluate(() => {
      const table = document.createElement("div");
      table.id = "table";
      table.style.cssText = "height: 1000px; overflow-x: auto";
      const content = document.createElement("div");
      content.style.cssText = "width: 3000px; height: 10px";
      table.append(content);
      document.querySelector("#main")!.prepend(table);
    });
    await page.mouse.move(600, 600);
    await page.mouse.wheel(20, 300);
    await expect.poll(getScroll).toEqual({ main: 300, sidebar: 0, page: 0 });
    expect(await page.locator("#table").evaluate((table) => table.scrollLeft)).toBe(20);
  });

  test(`${packageName} - should scroll the page when its element is at the end`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.evaluate(() => {
      const list = document.createElement("div");
      list.id = "list";
      list.style.cssText =
        "position: absolute; top: 400px; left: 0; width: 400px; height: 200px; overflow: auto";
      list.append(document.createElement("p"));
      list.querySelector("p")!.style.height = "250px";
      document.body.append(list);
    });
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await page.mouse.wheel(0, 100);
    const list = page.locator("#list");
    await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.mouse.wheel(0, 100);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test(`${packageName} - should let the user scroll inside the target`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.locator("#target").evaluate((target) => {
      target.style.overflow = "auto";
      const content = document.createElement("div");
      content.style.height = "500px";
      target.append(content);
    });
    await page.mouse.move(TARGET.left + 150, TARGET.top + 80);
    await page.mouse.wheel(0, 60);
    await expect
      .poll(() => page.locator("#target").evaluate((target) => target.scrollTop))
      .toBe(60);
  });

  test(`${packageName} - blocked click shouldn't close a menu of the page`, async ({ page }) => {
    await openPage(page, packageName, [getTooltip({ targetElement: "#menu" })]);
    await addMenu(page);
    await page.locator("#menu-button").click();
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
    await expect(page.locator("#menu")).toBeVisible();
    await page.getByText("Menu item").click();
    await expect(page).toHaveTitle("picked");
  });

  test(`${packageName} - menu should work with its own tour step`, async ({ page }) => {
    await openPage(page, packageName, [
      getTour({
        tourBlocks: [
          getTooltipStep(
            { title: "Step 1", targetElement: "#menu-button" },
            { propertyMeta: [], tourWait: { interaction: "dom-element", element: "#menu" } },
          ),
          getTooltipStep(
            { title: "Step 2", targetElement: "#menu" },
            { propertyMeta: [], tourWait: { interaction: "not-dom-element", element: "#menu" } },
          ),
          getTooltipStep({ title: "Step 3" }),
        ],
      }),
    ]);
    await addMenu(page);
    await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
    await page.locator("#menu-button").click();
    await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    await page.getByText("Menu item").click();
    await expect(page).toHaveTitle("picked");
    await expect(page.locator("#menu")).toHaveCount(0);
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
  });

  for (const [button, title] of [
    ["Continue", "Step 3"],
    ["Previous", "Step 1"],
    ["Close", undefined],
  ] as const) {
    test(`${packageName} - ${button} should work when it closes the menu that the tooltip points at`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getMenuTour()]);
      await addMenu(page);
      await openMenu(page, "Step 2");
      await page.evaluate(() => {
        window.pagePresses = [];
      });
      await page.getByRole("button", { name: button, exact: true }).click(PRESS);
      if (title) await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.locator(TOOLTIP)).toHaveCount(title ? 1 : 0);
      await expect(page.locator("#menu")).toHaveCount(0);
      expect(await getPresses(page)).toEqual(
        expect.arrayContaining(["pointerdown", "mousedown", "click"]),
      );
    });
  }

  for (const closing of Object.keys(MENU_CLOSINGS) as MenuClosing[]) {
    test(`${packageName} - tooltip buttons should work with a menu that ${closing}`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getTooltip({ targetElement: "#menu" })]);
      await addMenu(page, closing);
      await openMenu(page, "Title");
      await page.getByRole("button", { name: "Close" }).click(PRESS);
      await expect(page.locator(TOOLTIP)).toHaveCount(0);
      await expect(page.locator("#menu")).toBeHidden();
      // The tooltip would come back with the menu
      await page.locator("#menu-button").click();
      await expect(page.locator("#menu").last()).toBeVisible();
      await waitForAnimations(page);
      await expect(page.locator(TOOLTIP)).toHaveCount(0);
    });
  }

  test(`${packageName} - press shouldn't skip the step that starts when the menu closes`, async ({
    page,
  }) => {
    await openPage(page, packageName, [
      getTour({
        tourBlocks: [
          getWaitStep({ interaction: "dom-element", element: "#menu" }),
          getTooltipStep(
            { title: "Step 2", targetElement: "#menu" },
            { tourWait: { interaction: "not-dom-element", element: "#menu" } },
          ),
          getTooltipStep({ title: "Step 3" }),
          getTooltipStep({ title: "Step 4" }),
        ],
      }),
    ]);
    // The next step comes up at the place of the menu, with its button under the mouse
    await page.locator("#target").evaluate((target) => {
      target.style.top = "300px";
      target.style.left = "300px";
      target.style.width = "80px";
      target.style.height = "20px";
      target.replaceChildren();
    });
    await addMenu(page);
    await openMenu(page, "Step 2");
    await page.getByText("Continue", { exact: true }).click(PRESS);
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
    await waitForAnimations(page);
    await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
  });

  test(`${packageName} - closing a tour shouldn't start the step that comes when the menu closes`, async ({
    page,
  }) => {
    await openPage(page, packageName, [
      getTour({
        tourBlocks: [
          getWaitStep({ interaction: "dom-element", element: "#menu" }),
          getTooltipStep(
            { title: "Step 2", targetElement: "#menu", dismissible: true },
            { tourWait: { interaction: "not-dom-element", element: "#menu" } },
          ),
          getTooltipStep({ title: "Step 3", targetElement: "#space", scrollPosition: "bottom" }),
        ],
      }),
    ]);
    await addMenu(page);
    await openMenu(page, "Step 2");
    await page.getByRole("button", { name: "Close" }).click(PRESS);
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    await page.evaluate(async () => {
      for (let frame = 0; frame < 10; frame++) await new Promise(requestAnimationFrame);
    });
    await expect(page.locator("[data-flows-tooltip-target]")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test(`${packageName} - tooltip should follow its target again after a press`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await waitForAnimations(page);
    const getLeft = async () => (await page.locator(TOOLTIP).boundingBox())!.x;
    const left = await getLeft();
    await page.getByText("Title", { exact: true }).hover();
    await page.mouse.down();
    await page.locator("#target").evaluate(async (target) => {
      target.style.left = "300px";
      for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
    });
    expect(await getLeft()).toBe(left);
    await page.mouse.up();
    await expect.poll(getLeft).toBe(left - 300);
    expect(await isBlocked(page, TARGET.left + 150, TARGET.top + 80)).toBe(true);
    expect(await isBlocked(page, 450, TARGET.top + 80)).toBe(false);
  });

  test(`${packageName} - tooltip should go away with the menu when no click comes`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip({ targetElement: "#menu" })]);
    await addMenu(page);
    await openMenu(page, "Title");
    await page.getByRole("button", { name: "Close" }).hover();
    await page.mouse.down();
    await expect(page.locator("#menu")).toHaveCount(0);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await page.mouse.up();
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    expect(await isPageBlocked(page)).toBe(false);
  });

  test(`${packageName} - click on the overlay should still close an open hint`, async ({
    page,
  }) => {
    const hint = getBlock({
      componentType: "BasicsV2Hint",
      data: { title: "Hint", body: "", targetElement: "h1" },
    });
    await openPage(page, packageName, [getTooltip(), hint]);
    await expect(page.locator(TOOLTIP).first()).toBeVisible();
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
    await page.mouse.click(OUTSIDE.x, OUTSIDE.y);
    await expect(page.locator(HINT)).toHaveCount(0);
    await expect(page.locator(TOOLTIP)).toBeVisible();
  });

  test(`${packageName} - overlay shouldn't cover the debug panel or a native dialog`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getTooltip()]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.locator(".flows-debug-menu").click();
    await expect(page.locator(".flows-debug-popover")).toBeVisible();

    await page.evaluate(() => {
      const dialog = document.createElement("dialog");
      const button = document.createElement("button");
      button.textContent = "Close dialog";
      button.addEventListener("click", () => {
        dialog.close();
      });
      dialog.append(button);
      document.body.append(dialog);
      document.querySelector("#handle")!.addEventListener("click", () => {
        dialog.showModal();
      });
    });
    await page.locator("#handle").click();
    await page.getByText("Close dialog").click();
    await expect(page.locator("dialog")).toBeHidden();
    await expect(page.locator(TOOLTIP)).toBeVisible();
  });
};

run("js");
run("react");
