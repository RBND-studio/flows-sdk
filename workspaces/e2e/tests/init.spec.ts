import type { Block, BlockUpdatesPayload } from "@flows/shared";
import type { Route, WebSocketRoute } from "@playwright/test";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import { getApiSurvey, getSlotTour, mockBlocksEndpoint } from "./utils";

let ws: WebSocketRoute | null = null;
test.beforeEach(async ({ page }) => {
  ws = null;
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    (_ws) => {
      ws = _ws;
    },
  );
});

const getBlock = (): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  type: "component",
  componentType: "BasicsV2Modal",
  data: { title: "Hello world", body: "" },
  exitNodes: [],
  slottable: false,
  propertyMeta: [],
});

const run = (packageName: string) => {
  test(`${packageName} - should call blocks with correct parameters`, async ({ page }) => {
    await mockBlocksEndpoint(page, []);
    const blocksReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" &&
        /@flows\/[^@]*@\d+\.\d+.\d+/.test(headers["x-flows-version"] ?? "") &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.userProperties.email === "test@flows.sh" &&
        body.userProperties.age === 10 &&
        body.language === undefined
      );
    });
    await page.goto(`/${packageName}.html`);
    await blocksReq;
  });
  test(`${packageName} - should call custom apiUrl`, async ({ page }) => {
    await mockBlocksEndpoint(page, []);
    const blocksReq = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://custom.api.flows.com/v2/sdk/blocks" &&
        (headers["x-flows-version"] ?? "").startsWith("@flows/") &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.userProperties.email === "test@flows.sh" &&
        body.userProperties.age === 10 &&
        body.language === undefined
      );
    });
    const urlParams = new URLSearchParams();
    urlParams.set("apiUrl", "https://custom.api.flows.com");
    await page.goto(`/${packageName}.html?${urlParams.toString()}`);
    await blocksReq;
  });
  test(`${packageName} - should apply update messages after /blocks is received`, async ({
    page,
  }) => {
    let blocksRoute: Route | null = null;
    await page.route("**/v2/sdk/blocks", (route) => {
      blocksRoute = route;
    });
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".current-blocks")).toHaveText(JSON.stringify([]));
    // /blocks is requested once the websocket opens, so both routes now belong to this page
    await expect.poll(() => blocksRoute).not.toBeNull();
    expect(ws).not.toBeNull();
    const block = getBlock();
    const payload: BlockUpdatesPayload = {
      exitedBlockIds: [],
      updatedBlocks: [block],
    };
    ws?.send(JSON.stringify(payload));
    await expect(page.getByText("Hello world", { exact: true })).toBeHidden();
    await (blocksRoute as Route | null)?.fulfill({ json: { blocks: [], meta: {} } });
    await expect(page.getByText("Hello world", { exact: true })).toBeVisible();
  });

  test(`${packageName} - should render blocks of an older API`, async ({
    page,
    allowApiMismatch,
  }) => {
    allowApiMismatch("An older API can leave out fields that the current one always sends", [
      "meta",
      "blocks[0].propertyMeta",
      "blocks[1].propertyMeta",
      "blocks[1].tourBlocks[0].propertyMeta",
      "blocks[2].propertyMeta",
      "blocks[2].survey.blockStateId",
    ]);
    const tour = getSlotTour({ text: "Tour card" });
    const survey: Block = {
      ...getBlock(),
      blockStateId: randomUUID(),
      type: "survey",
      componentType: "BasicsV2SurveyPopover",
      data: {},
      survey: getApiSurvey([
        { id: randomUUID(), type: "freeform", title: "Question", description: "", optional: true },
      ]),
    };
    const withoutPropertyMeta = { propertyMeta: undefined };
    await page.route("**/v2/sdk/blocks", (route) =>
      route.fulfill({
        json: {
          blocks: [
            { ...getBlock(), ...withoutPropertyMeta },
            {
              ...tour,
              ...withoutPropertyMeta,
              tourBlocks: tour.tourBlocks?.map((step) => ({ ...step, ...withoutPropertyMeta })),
            },
            {
              ...survey,
              ...withoutPropertyMeta,
              survey: { id: survey.survey?.id, questions: survey.survey?.questions },
            },
          ],
        },
      }),
    );
    await page.goto(`/${packageName}.html`);
    await expect(page.getByText("Hello world", { exact: true })).toBeVisible();
    await expect(page.getByText("Tour card", { exact: true })).toBeVisible();
    await expect(page.getByText("Question", { exact: true })).toBeVisible();
  });
};

test("react - should refetch blocks on userProperties change", async ({ page }) => {
  await mockBlocksEndpoint(page, []);
  const firstBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return (
      req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.userProperties.count === 0
    );
  });
  await page.goto(`/react.html`);
  await firstBlocksReq;
  const secondBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return (
      req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.userProperties.count === 1
    );
  });
  await page.getByText("Increment", { exact: true }).click();
  await secondBlocksReq;
});
test("react - should refetch blocks on language change", async ({ page }) => {
  await mockBlocksEndpoint(page, []);
  const firstBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.language === undefined;
  });
  await page.goto(`/react.html`);
  await firstBlocksReq;
  const secondBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.language === "en";
  });
  await page.getByText("Change language", { exact: true }).click();
  await secondBlocksReq;
});
test("react - should reconnect ws and refetch blocks on userId change", async ({ page }) => {
  await mockBlocksEndpoint(page, []);
  const firstBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return (
      req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.userId === "testUserId"
    );
  });
  await page.goto(`/react.html`);
  await firstBlocksReq;
  const initialWs = ws;
  const secondBlocksReq = page.waitForRequest((req) => {
    const body = req.postDataJSON();
    return (
      req.url() === "https://api.flows-cloud.com/v2/sdk/blocks" && body.userId === "testUserId-1"
    );
  });
  await page.getByText("Increment user id", { exact: true }).click();
  await secondBlocksReq;
  expect(ws).not.toBeNull();
  expect(ws).not.toEqual(initialWs);
});

run("js");
run("react");
