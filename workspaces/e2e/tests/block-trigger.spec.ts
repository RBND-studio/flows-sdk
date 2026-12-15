import type { Block } from "@flows/shared";
import test, { expect } from "@playwright/test";
import { randomUUID } from "crypto";
import { mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getBlock = (): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "component",
  componentType: "BlockTrigger",
  data: {
    f__exit_nodes: ["trigger"],
    title: "Block Trigger title",
    items: [
      { text: "first item", f__exit_nodes: [] },
      {
        text: "second item",
        f__exit_nodes: ["trigger"],
      },
    ],
  },
  slottable: false,
  exitNodes: [],
  propertyMeta: [],
});

const run = (packageName: string) => {
  test(`${packageName} - shouldn't pass trigger with empty array`, async ({ page }) => {
    const sentEvents: { name?: string; propertyKey?: string }[] = [];
    page.on("request", (req) => {
      if (req.method() !== "POST" || !req.url().includes("v2/sdk/events")) return;
      const body = req.postDataJSON() as { name?: string; propertyKey?: string } | null;
      if (body?.name === "block-activated") return;
      sentEvents.push({ name: body?.name, propertyKey: body?.propertyKey });
    });
    await page.route("https://api.flows-cloud.com/v2/sdk/events", (route) =>
      route.fulfill({ status: 200 }),
    );
    await mockBlocksEndpoint(page, [getBlock()]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Block Trigger title", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "first item" }).click();

    // The event queue sends events one at a time in order, so once the root trigger's event is
    // sent, any event the first click queued has been sent before it.
    const rootTriggerReq = page.waitForRequest(
      (req) => req.url().includes("v2/sdk/events") && req.postDataJSON()?.propertyKey === "trigger",
    );
    await page.getByRole("button", { name: "Trigger" }).click();
    await rootTriggerReq;
    expect(sentEvents).toEqual([{ name: "transition", propertyKey: "trigger" }]);
  });
  test(`${packageName} - should pass trigger with exit nodes`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getBlock()]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Block Trigger title", { exact: true })).toBeVisible();

    const rootBlockTriggerReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.name === "transition" &&
        body.propertyKey === "trigger"
      );
    });
    await page.getByRole("button", { name: "Trigger" }).click();
    await rootBlockTriggerReq;
    await expect(page.getByText("Block Trigger title", { exact: true })).toBeVisible();
  });
  test(`${packageName} - should pass trigger to array item`, async ({ page }) => {
    await mockBlocksEndpoint(page, [getBlock()]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Block Trigger title", { exact: true })).toBeVisible();

    const arrayBlockTriggerReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.name === "transition" &&
        body.propertyKey === "items.1.trigger"
      );
    });
    await page.getByRole("button", { name: "second item" }).click();
    await arrayBlockTriggerReq;
    await expect(page.getByText("Block Trigger title", { exact: true })).toBeVisible();
  });
};

run("js");
run("react");
