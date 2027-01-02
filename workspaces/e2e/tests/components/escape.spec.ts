import type { Block, TourStep } from "@flows/shared";
import type { Page } from "@playwright/test";
import {
  CARD,
  CHECKLIST,
  HINT,
  HOTSPOT,
  MODAL,
  SURVEY,
  TOOLTIP,
  getState,
} from "../component-states";
import { expect, test } from "../fixtures";
import { getBlock, getTour, getTourStep, gotoAndWaitForBlocks, mockBlocksEndpoint } from "../utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const COMPONENTS = [
  ["modal", MODAL, { componentType: "BasicsV2Modal", data: {} }],
  ["tooltip", TOOLTIP, { componentType: "BasicsV2Tooltip", data: { targetElement: "h1" } }],
] as const;
const CARD_COMPONENT = {
  componentType: "BasicsV2Card",
  data: {},
  slottable: true,
  slotId: "my-slot",
} as const;
type Component = (typeof COMPONENTS)[number][2] | typeof CARD_COMPONENT;

const getComponent = ({ data, ...component }: Component, properties: Block["data"] = {}): Block =>
  getBlock({
    ...component,
    exitNodes: ["close"],
    data: { title: "Title", body: "", dismissible: true, ...data, ...properties },
  });
const getTourWith = ({ data, ...component }: Component, properties: Block["data"] = {}): Block => {
  const step = (title: string): TourStep =>
    getTourStep({
      ...component,
      data: { title, body: "", dismissible: true, ...data, ...properties },
    });
  return getTour({ tourBlocks: [step("Title"), step("Step 2")] });
};

const openPage = async (page: Page, packageName: string, blocks: Block[]): Promise<void> => {
  await mockBlocksEndpoint(page, blocks);
  await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.id = "page-field";
    document.body.prepend(input);
  });
};
const focusPage = (page: Page): Promise<void> => page.locator("#page-field").focus();

const waitForExit = (page: Page, exitNode: string) =>
  page.waitForRequest(
    (request) =>
      request.url().endsWith("/v2/sdk/events") &&
      request.postDataJSON().name === "transition" &&
      request.postDataJSON().propertyKey === exitNode,
  );

/** Presses Escape and returns whether a component used the key. */
const pressEscape = async (page: Page): Promise<boolean> => {
  await page.evaluate(() => {
    document.title = "no key";
    window.addEventListener(
      "keydown",
      (event) => {
        // After the listeners of the SDK
        setTimeout(() => {
          document.title = event.defaultPrevented ? "used" : "not used";
        });
      },
      { once: true, capture: true },
    );
  });
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveTitle("no key");
  return (await page.title()) === "used";
};

const run = (packageName: "js" | "react") => {
  for (const [name, selector, component] of COMPONENTS) {
    test(`${packageName} - Escape should close a ${name}`, async ({ page }) => {
      await openPage(page, packageName, [getComponent(component)]);
      await expect(page.locator(selector)).toBeVisible();
      await focusPage(page);
      const exit = waitForExit(page, "close");
      expect(await pressEscape(page)).toBe(true);
      await exit;
      await expect(page.locator(selector)).toHaveCount(0);
      expect(await pressEscape(page)).toBe(false);
    });

    test(`${packageName} - Escape should end a tour with a ${name}`, async ({ page }) => {
      await openPage(page, packageName, [getTourWith(component)]);
      await expect(page.locator(selector)).toBeVisible();
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
      await focusPage(page);
      const exit = waitForExit(page, "cancel");
      expect(await pressEscape(page)).toBe(true);
      await exit;
      await expect(page.locator(selector)).toHaveCount(0);
    });

    test(`${packageName} - Escape shouldn't close a ${name} that isn't dismissible`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getComponent(component, { dismissible: false })]);
      await expect(page.locator(selector)).toBeVisible();
      expect(await pressEscape(page)).toBe(false);
      await expect(page.locator(selector)).toBeVisible();
    });

    test(`${packageName} - Escape should close a ${name} without an overlay only when it has the focus`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getComponent(component, { hideOverlay: true })]);
      await expect(page.locator(selector)).toBeVisible();
      await focusPage(page);
      expect(await pressEscape(page)).toBe(false);
      await expect(page.locator(selector)).toBeVisible();
      await page.getByRole("button", { name: "Close" }).focus();
      expect(await pressEscape(page)).toBe(true);
      await expect(page.locator(selector)).toHaveCount(0);
    });
  }

  for (const [name, exitNode, block] of [
    ["card", "close", getComponent(CARD_COMPONENT)],
    ["tour card", "cancel", getTourWith(CARD_COMPONENT)],
  ] as const) {
    test(`${packageName} - Escape should close a ${name} only when it has the focus`, async ({
      page,
    }) => {
      await openPage(page, packageName, [block]);
      await expect(page.locator(CARD)).toBeVisible();
      await focusPage(page);
      expect(await pressEscape(page)).toBe(false);
      await expect(page.locator(CARD)).toBeVisible();
      await page.getByRole("button", { name: "Close" }).focus();
      const exit = waitForExit(page, exitNode);
      expect(await pressEscape(page)).toBe(true);
      await exit;
      await expect(page.locator(CARD)).toHaveCount(0);
    });
  }

  test(`${packageName} - Escape shouldn't close a component when the page uses the key`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getComponent(COMPONENTS[1][2])]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.evaluate(() => {
      document.addEventListener("keydown", (event) => {
        event.preventDefault();
      });
    });
    await page.keyboard.press("Escape");
    // Closing would send this event
    const exit = waitForExit(page, "close");
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await exit;
  });

  test(`${packageName} - Escape shouldn't close a component when the page adds a window listener later`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getComponent(COMPONENTS[1][2])]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.evaluate(() => {
      // Like a dialog of the page that closes with Escape
      const close = (event: KeyboardEvent): void => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        window.removeEventListener("keydown", close);
      };
      window.addEventListener("keydown", close);
    });
    expect(await pressEscape(page)).toBe(true);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    expect(await pressEscape(page)).toBe(true);
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
  });

  test(`${packageName} - Escape should close only the top component`, async ({ page }) => {
    await openPage(page, packageName, [
      getComponent(CARD_COMPONENT),
      getComponent(COMPONENTS[1][2]),
      getComponent(COMPONENTS[0][2]),
    ]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await expect(page.locator(MODAL)).toBeVisible();
    // Every overlay is above a card, also when the card has the focus
    await page.locator(CARD).getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(MODAL)).toHaveCount(0);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.locator(CARD).getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
    await expect(page.locator(CARD)).toBeVisible();
  });

  test(`${packageName} - Escape should close nothing below a component that isn't dismissible`, async ({
    page,
  }) => {
    await openPage(page, packageName, [
      getComponent(COMPONENTS[1][2]),
      {
        ...getComponent(COMPONENTS[0][2], { dismissible: false }),
        propertyMeta: [
          { type: "action", key: "primaryButton", value: { label: "Button", exitNode: "close" } },
        ],
      },
    ]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await expect(page.locator(MODAL)).toBeVisible();
    expect(await pressEscape(page)).toBe(false);
    await expect(page.locator(MODAL)).toBeVisible();
    await expect(page.locator(TOOLTIP)).toBeVisible();
  });

  test(`${packageName} - Escape should close a native dialog before the tooltip below it`, async ({
    page,
  }) => {
    await openPage(page, packageName, [getComponent(COMPONENTS[1][2])]);
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.evaluate(() => {
      const dialog = document.createElement("dialog");
      dialog.textContent = "Dialog";
      document.body.append(dialog);
      dialog.showModal();
    });
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toBeHidden();
    await expect(page.locator(TOOLTIP)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(TOOLTIP)).toHaveCount(0);
  });

  for (const type of ["dialog", "popover"] as const) {
    test(`${packageName} - Escape should close a native ${type} in a shadow root before the tooltip below it`, async ({
      page,
    }) => {
      await openPage(page, packageName, [getComponent(COMPONENTS[1][2])]);
      await expect(page.locator(TOOLTIP)).toBeVisible();
      await focusPage(page);
      await page.evaluate((elementType) => {
        const outer = document.createElement("div");
        const inner = document.createElement("div");
        outer.attachShadow({ mode: "open" }).append(inner);
        document.body.append(outer);
        const layer = document.createElement(elementType === "dialog" ? "dialog" : "div");
        layer.textContent = "Layer";
        inner.attachShadow({ mode: "open" }).append(layer);
        if (layer instanceof HTMLDialogElement) layer.showModal();
        else {
          layer.popover = "auto";
          layer.showPopover();
        }
      }, type);
      await expect(page.getByText("Layer", { exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByText("Layer", { exact: true })).toBeHidden();
      await expect(page.locator(TOOLTIP)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(TOOLTIP)).toHaveCount(0);
    });
  }

  for (const [name, selector, component] of COMPONENTS) {
    test(`${packageName} - Escape shouldn't close a ${name} below an open hint`, async ({
      page,
    }) => {
      const hint = getBlock({
        componentType: "BasicsV2Hint",
        data: { title: "Hint", body: "", targetElement: "h1" },
      });
      await openPage(page, packageName, [getComponent(component), hint]);
      await expect(page.locator(selector).first()).toBeVisible();
      await page.locator(HOTSPOT).click();
      await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
      expect(await pressEscape(page)).toBe(false);
      await expect(page.locator(HINT)).toBeVisible();
      await page.locator(HOTSPOT).click();
      await expect(page.locator(HINT)).toHaveCount(0);
      expect(await pressEscape(page)).toBe(true);
      await expect(page.locator(selector)).toHaveCount(0);
    });
  }

  test(`${packageName} - Escape should go to the page, a dialog and a hint before the modal below one without a way to leave it`, async ({
    page,
  }) => {
    const hint = getBlock({
      componentType: "BasicsV2Hint",
      data: { title: "Hint", body: "", targetElement: "h1" },
    });
    await openPage(page, packageName, [
      getComponent(COMPONENTS[0][2], { title: "Below" }),
      getComponent(COMPONENTS[0][2], { title: "Stuck", dismissible: false }),
      hint,
    ]);
    const below = page.getByText("Below", { exact: true });
    const stuck = page.getByText("Stuck", { exact: true });
    await expect(below).toBeAttached();
    await expect(stuck).toBeVisible();

    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveAttribute("data-open", "true");
    expect(await pressEscape(page)).toBe(false);
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveCount(0);

    await page.evaluate(() => {
      const host = document.createElement("div");
      document.body.append(host);
      const dialog = document.createElement("dialog");
      dialog.textContent = "Dialog";
      host.attachShadow({ mode: "open" }).append(dialog);
      dialog.showModal();
    });
    await page.keyboard.press("Escape");
    await expect(page.getByText("Dialog", { exact: true })).toBeHidden();
    await expect(below).toBeAttached();

    await page.evaluate(() => {
      window.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    });
    expect(await pressEscape(page)).toBe(true);
    await expect(below).toBeAttached();

    expect(await pressEscape(page)).toBe(true);
    await expect(below).toHaveCount(0);
    await expect(stuck).toBeVisible();
    expect(await pressEscape(page)).toBe(false);
  });

  test(`${packageName} - Escape shouldn't close a survey, a hint, the checklist or a tooltip below them`, async ({
    page,
  }) => {
    const blocks = ["survey, close", "hint, two buttons", "checklist, items"].flatMap(
      (name) => getState(name).blocks,
    );
    // Below the others, so it doesn't react while one of them has the focus
    await openPage(page, packageName, [getComponent(COMPONENTS[1][2]), ...blocks]);
    await page.locator(HOTSPOT).click();
    for (const selector of [SURVEY, HINT, CHECKLIST]) {
      const button = page.locator(selector).locator("button:enabled").first();
      await button.focus();
      await expect(button).toBeFocused();
      expect(await pressEscape(page)).toBe(false);
      await expect(page.locator(selector)).toBeVisible();
    }
    await focusPage(page);
    expect(await pressEscape(page)).toBe(false);
    await page.locator(HOTSPOT).click();
    await expect(page.locator(HINT)).toHaveCount(0);
    await focusPage(page);
    expect(await pressEscape(page)).toBe(true);
  });
};

run("js");
run("react");
