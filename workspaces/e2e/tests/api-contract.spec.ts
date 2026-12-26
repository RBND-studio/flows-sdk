import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Block } from "@flows/shared";
import type { Route } from "@playwright/test";
import { checkApiBody } from "./api-contract";
import { expect, test } from "./fixtures";
import { getBlock, getTour, getTourStep, gotoAndWaitForBlocks, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const checkBlock = (block: object): string[] =>
  checkApiBody(
    "POST /v2/sdk/blocks",
    "response",
    JSON.stringify({ blocks: [block], meta: {} }),
  ).map(({ path, message }) => `${path} ${message}`);

test.describe("messages", () => {
  test("valid blocks have no mismatch", () => {
    expect(checkBlock(getBlock({}))).toEqual([]);
    expect(checkBlock(getTour({ tourBlocks: [getTourStep({})] }))).toEqual([]);
  });

  test("a wrong field", () => {
    expect(checkBlock({ ...getBlock({}), slotID: "my-slot" })).toEqual([
      expect.stringMatching(/^blocks\[0\]\.slotID is not in the API, expected only .*\bslotId\b/),
    ]);
  });

  test("a missing required field", () => {
    expect(checkBlock({ ...getBlock({}), exitNodes: undefined })).toEqual([
      "blocks[0].exitNodes is missing, expected array",
    ]);
  });

  test("a wrong type", () => {
    expect(checkBlock({ ...getBlock({}), slottable: "yes" })).toEqual([
      'blocks[0].slottable expected boolean, got "yes"',
    ]);
  });

  test("a wrong type inside an optional object", () => {
    const step = { ...getTourStep({}), tourWait: { ms: "100" } };
    expect(checkBlock({ ...getTour({ tourBlocks: [] }), tourBlocks: [step] })).toEqual([
      'blocks[0].tourBlocks[0].tourWait.ms expected number or null, got "100"',
    ]);
  });

  test("a value outside an enum", () => {
    const workflow = {
      id: "workflow",
      workflow_status: "enabled",
      frequency: "sometimes",
      user_state: "completed",
      entered_at: null,
      exited_at: null,
    };
    const text = JSON.stringify({ workflows: [workflow] });
    expect(checkApiBody("POST /v2/sdk/workflows", "response", text)).toEqual([
      {
        path: "workflows[0].frequency",
        message: 'expected "once" or "every-time", got "sometimes"',
      },
    ]);
  });

  test("a body where the API sends none", () => {
    expect(checkApiBody("POST /v2/sdk/events", "response", "")).toEqual([]);
    expect(checkApiBody("POST /v2/sdk/events", "response", "{}")).toEqual([
      { path: "body", message: 'expected no body, got "{}"' },
    ]);
  });

  test("an unknown endpoint", () => {
    expect(checkApiBody("POST /v2/sdk/unknown", "response", "{}")).toEqual([
      { path: "url", message: "is not an endpoint of the API" },
    ]);
  });

  test("a wrong request", () => {
    const text = JSON.stringify({ organizationId: "orgId", environment: "prod", user: "me" });
    expect(checkApiBody("POST /v2/sdk/workflows", "request", text)).toEqual([
      { path: "userId", message: "is missing, expected string" },
      { path: "user", message: expect.stringContaining("is not in the API") },
    ]);
  });
});

const run = (packageName: string) => {
  // `allowApiMismatch` fails for a path without a mismatch, so these tests prove that the fixture
  // sees the mocks
  test(`${packageName} - finds mismatches in mocks of the page`, async ({
    page,
    allowApiMismatch,
  }) => {
    allowApiMismatch("Checks the check", ["blocks[0].slotID", "blocks[0].workflowId"]);
    const block = { ...getBlock({}), workflowId: undefined, slotID: "my-slot" };
    await mockBlocksEndpoint(page, [block as unknown as Block]);
    await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  });

  test(`${packageName} - finds mismatches in mocks of the browser context`, async ({
    page,
    context,
    allowApiMismatch,
  }) => {
    allowApiMismatch("Checks the check", ["meta"]);
    await context.route("**/v2/sdk/blocks", (route) => route.fulfill({ json: { blocks: [] } }));
    await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  });

  test(`${packageName} - finds responses that are not mocked`, async ({
    page,
    allowApiMismatch,
  }) => {
    allowApiMismatch("Checks the check", ["body"]);
    const server = createServer((_, response) => {
      response.setHeader("Access-Control-Allow-Origin", "*");
      response.setHeader("Access-Control-Allow-Headers", "*");
      response.end(JSON.stringify({ blocks: [], meta: {} }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await gotoAndWaitForBlocks(page, `/${packageName}.html?apiUrl=${encodeURIComponent(apiUrl)}`);
    server.close();
  });

  test(`${packageName} - finds mismatches in requests`, async ({ page, allowApiMismatch }) => {
    allowApiMismatch("Checks the check", ["name"]);
    await mockBlocksEndpoint(page, []);
    await page.route("**/v2/sdk/events", (route) => route.fulfill({ status: 200 }));
    await gotoAndWaitForBlocks(page, `/${packageName}.html`);
    await page.evaluate(async () => {
      const event = { organizationId: "orgId", environment: "prod", userId: "me", name: "unknown" };
      await fetch("https://api.flows-cloud.com/v2/sdk/events", {
        method: "POST",
        body: JSON.stringify(event),
      });
    });
  });

  test(`${packageName} - keeps page.unroute working`, async ({ page }) => {
    const wrongMock = (route: Route) => route.fulfill({ json: { blocks: "wrong" } });
    await mockBlocksEndpoint(page, []);
    await page.route("**/v2/sdk/blocks", wrongMock);
    await page.unroute("**/v2/sdk/blocks", wrongMock);
    const disposable = await page.route("**/v2/sdk/blocks", wrongMock);
    await disposable.dispose();
    await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  });

  test(`${packageName} - ignores mocked errors`, async ({ page }) => {
    await page.route("**/v2/sdk/blocks", (route) =>
      route.fulfill({ status: 500, json: { message: "Internal server error" } }),
    );
    await gotoAndWaitForBlocks(page, `/${packageName}.html`);
  });
};

run("js");
run("react");
