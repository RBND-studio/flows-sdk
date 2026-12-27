import { expect, test } from "./fixtures";
import { getBlock, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const run = (packageName: string) => {
  test(`${packageName} - should pass block key to component props`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getBlock({
        key: "my-block-key",
        componentType: "Card",
        data: { text: "My card" },
        slottable: true,
        slotId: "my-slot",
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("key: my-block-key", { exact: true })).toBeVisible();
  });
};

run("js");
run("react");
