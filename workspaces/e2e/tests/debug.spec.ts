import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getBlock, mockBlocksEndpoint } from "./utils";
import { randomUUID } from "node:crypto";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const organizationId = randomUUID();

const CUSTOMER_ORIGIN = "https://app.example.com";

/** Serves the test app from `CUSTOMER_ORIGIN`, as if a customer had deployed it there. */
const serveFromCustomerOrigin = async (page: Page): Promise<void> => {
  await page.route(`${CUSTOMER_ORIGIN}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    // Not `route.fetch`: in Firefox it sends the original host, which `vite preview` refuses
    await route.fulfill({ response: await page.request.get(pathname + search) });
  });
};

/** Opens the page and waits for a block, so the SDK has decided whether to show the panel. */
const gotoAndWaitForCard = async (page: Page, url: string): Promise<void> => {
  await mockBlocksEndpoint(page, [
    getBlock({
      componentType: "Card",
      data: { text: "Loaded" },
      slottable: true,
      slotId: "my-slot",
    }),
  ]);
  await page.goto(url);
  await expect(page.getByText("Loaded", { exact: true })).toBeVisible();
};

/** The SDK picks the keys by the user agent, which doesn't have to match the system of the test. */
const pressDefaultShortcut = async (page: Page): Promise<void> => {
  const isMac = await page.evaluate(() => navigator.userAgent.includes("Mac"));
  await page.keyboard.press(`${isMac ? "Meta" : "Control"}+Alt+Shift+F`);
};

/**
 * The panel loads in a separate chunk, so a check that it's hidden can pass before it appears. The
 * shortcut switches the panel, so it opens only if the panel was off.
 */
const expectPanelToBeOff = async (page: Page): Promise<void> => {
  await expect(page.locator(".flows-debug")).toBeHidden();
  await pressDefaultShortcut(page);
  await expect(page.locator(".flows-debug-popover")).toBeVisible();
};

const run = (packageName: string) => {
  test(`${packageName} - should show debug panel`, async ({ page }) => {
    await mockBlocksEndpoint(page, []);

    const currentUrl = `/${packageName}.html?organizationId=${organizationId}&language=fr&signature=my-signature`;

    await page.goto(currentUrl);

    await expect(page.locator(".flows-debug-menu")).toBeVisible();
    // debug.css applies under the strict CSP
    await expect(page.locator(".flows-debug")).toHaveCSS("position", "fixed");
    await page.locator(".flows-debug-menu").click();

    await expect(page.locator(".flows-debug-popover")).toBeVisible();

    const firstItem = page.locator(".flows-debug-item").nth(0);
    await expect(firstItem).toContainText("User");
    await expect(firstItem).toContainText("testUserId");
    await firstItem.click();

    await expect(page.getByText("User Information", { exact: true })).toBeVisible();
    await expect(page.getByText("testUserId", { exact: true })).toBeVisible();
    await expect(page.getByText("my-signature", { exact: true })).toBeVisible();
    await expect(page.getByText("fr", { exact: true })).toBeVisible();
    await expect(page.getByText("test@flows.sh")).toBeVisible();
    await page.getByLabel("Go back", { exact: true }).click();

    const secondItem = page.locator(".flows-debug-item").nth(1);
    await expect(secondItem).toContainText("SDK setup");
    await expect(secondItem).toContainText("Valid");
    await secondItem.click();

    await expect(page.getByText("SDK Setup", { exact: true })).toBeVisible();
    await expect(page.getByText(organizationId, { exact: true })).toBeVisible();
    await expect(page.getByText("prod", { exact: true })).toBeVisible();
    await expect(page.getByText("Organization ID is valid.", { exact: true })).toBeVisible();
    await expect(page.getByText("User ID is set.", { exact: true })).toBeVisible();
    await expect(page.getByText("Environment is set.", { exact: true })).toBeVisible();
    await expect(page.getByText("API responded successfully.", { exact: true })).toBeVisible();
    await page.getByLabel("Go back", { exact: true }).click();

    const thirdItem = page.locator(".flows-debug-item").nth(2);
    await expect(thirdItem).toContainText("Blocks");
    await expect(thirdItem).toContainText("0 loaded");
    await thirdItem.click();

    await expect(page.getByText("Blocks", { exact: true })).toBeVisible();
    await expect(page.getByText("Loaded blocks: 0", { exact: true })).toBeVisible();
    await expect(page.getByText("Blocks JSON:", { exact: true })).toBeVisible();
    await expect(page.locator(".flows-debug-code-block")).toContainText("[]");
    await page.getByLabel("Go back", { exact: true }).click();

    const fourthItem = page.locator(".flows-debug-item").nth(3);
    await expect(fourthItem).toContainText("Pathname");
    await expect(fourthItem).toContainText(currentUrl);
    await fourthItem.click();

    await expect(page.getByText("Pathname", { exact: true })).toBeVisible();
    await expect(page.getByText(currentUrl, { exact: true })).toBeVisible();
    await expect(
      page.getByText("This pathname is used when evaluating page targeting conditions.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByLabel("Go back", { exact: true }).click();

    const settingsItem = page.locator(".flows-debug-item").nth(4);

    await expect(settingsItem).toContainText("Settings");
    await expect(settingsItem).toContainText(/@flows\/(js|react)@\d+\.\d+\.\d+/);
    await settingsItem.click();

    await expect(page.locator(".flows-debug-bottom-right")).toBeVisible();
    await expect(page.locator(".flows-debug-top-left")).toBeHidden();
    await page.locator("#debug-panel-position").selectOption("top-left");
    await expect(page.locator(".flows-debug-top-left")).toBeVisible();
    await expect(page.locator(".flows-debug-bottom-right")).toBeHidden();
    const shortcutList = page.locator(".flows-debug-shortcut-list");

    await expect(shortcutList).toContainText(/(Ctrl|Cmd)/);
    await expect(shortcutList).toContainText(/(Alt|Option)/);
    await expect(shortcutList).toContainText("Shift");
    await expect(shortcutList).toContainText("F");
    await expect(page.getByText("Open docs")).toHaveAttribute(
      "href",
      "https://flows.sh/docs/sdk-overview#debug-mode",
    );
    await expect(page.getByText("SDK version", { exact: true })).toBeVisible();
    await expect(page.getByText(/@flows\/(js|react)@\d+\.\d+\.\d+/, { exact: true })).toBeVisible();
    await page.getByLabel("Go back", { exact: true }).click();

    await expect(page.getByText("Open Flows dashboard", { exact: true })).toHaveAttribute(
      "href",
      `https://app.flows.sh/org/${organizationId}`,
    );
  });

  test(`${packageName} - should be off by default outside localhost`, async ({ page }) => {
    await serveFromCustomerOrigin(page);
    await gotoAndWaitForCard(page, `${CUSTOMER_ORIGIN}/${packageName}.html`);
    await expectPanelToBeOff(page);
  });

  test(`${packageName} - should show the panel outside localhost with debug enabled`, async ({
    page,
  }) => {
    await serveFromCustomerOrigin(page);
    await gotoAndWaitForCard(page, `${CUSTOMER_ORIGIN}/${packageName}.html?debug=true`);
    await expect(page.locator(".flows-debug-menu")).toBeVisible();
    await expect(page.locator(".flows-debug-popover")).toBeHidden();
  });

  test(`${packageName} - should be off on localhost with debug disabled`, async ({ page }) => {
    await gotoAndWaitForCard(page, `/${packageName}.html?debug=false`);
    await expectPanelToBeOff(page);
  });

  test(`${packageName} - should open and close the panel with the default shortcut`, async ({
    page,
  }) => {
    await gotoAndWaitForCard(page, `/${packageName}.html`);
    await expect(page.locator(".flows-debug-menu")).toBeVisible();

    await pressDefaultShortcut(page);
    await expect(page.locator(".flows-debug")).toBeHidden();

    await pressDefaultShortcut(page);
    await expect(page.locator(".flows-debug-popover")).toBeVisible();
  });

  test(`${packageName} - should remember in the tab that the shortcut closed the panel`, async ({
    page,
  }) => {
    await gotoAndWaitForCard(page, `/${packageName}.html`);
    await expect(page.locator(".flows-debug-menu")).toBeVisible();
    await pressDefaultShortcut(page);
    await expect(page.locator(".flows-debug")).toBeHidden();

    await gotoAndWaitForCard(page, `/${packageName}.html`);
    await expectPanelToBeOff(page);
  });

  test(`${packageName} - should replace the default shortcut with a custom one`, async ({
    page,
  }) => {
    await gotoAndWaitForCard(page, `/${packageName}.html?debug=false&customDebugShortcut=true`);

    // If the default shortcut still opened the panel, the custom one would close it
    await pressDefaultShortcut(page);
    await page.keyboard.press("F2");
    await expect(page.locator(".flows-debug-popover")).toBeVisible();

    await page.keyboard.press("F2");
    await expect(page.locator(".flows-debug")).toBeHidden();
  });

  for (const { presses, panels } of [
    { presses: 2, panels: 0 },
    { presses: 3, panels: 1 },
  ])
    test(`${packageName} - should show ${panels} panels after ${presses} shortcuts while it is loading`, async ({
      page,
    }) => {
      let panelUrl = "";
      let loadPanel = (): void => {};
      const canLoad = new Promise<void>((resolve) => {
        loadPanel = resolve;
      });
      await page.route(/\/debug-panel[^/]*\.js$/, async (route) => {
        panelUrl = route.request().url();
        await canLoad;
        await route.continue();
      });
      await gotoAndWaitForCard(page, `/${packageName}.html?debug=false&customDebugShortcut=true`);

      const panelRequest = page.waitForRequest(/\/debug-panel[^/]*\.js$/);
      await page.keyboard.press("F2");
      await panelRequest;
      for (let press = 1; press < presses; press++) await page.keyboard.press("F2");
      loadPanel();
      // Resolves after the import in the SDK, because the browser loads a module only once
      await page.evaluate(`import(${JSON.stringify(panelUrl)}).then(() => {})`);
      await expect(page.locator(".flows-debug")).toHaveCount(panels);
    });
};

run("js");
run("react");
