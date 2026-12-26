import type { Block } from "@flows/shared";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import { getBlock, mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getBlocks = (): Block[] => {
  const workflowId = randomUUID();
  const blockStateValue = getBlock({
    workflowId,
    componentType: "BlockStateCmp",
    data: { title: "Block State Title" },
    propertyMeta: [{ key: "checked2", type: "state-memory", value: false }],
  });

  return [
    getBlock({
      workflowId,
      data: { title: "Modal Title" },
      propertyMeta: [{ key: "blockState", type: "block-state", value: blockStateValue }],
    }),
  ];
};

const run = (packageName: string) => {
  test(`${packageName} - should pass block state to the component props`, async ({ page }) => {
    const blocks = getBlocks();
    await mockBlocksEndpoint(page, blocks);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".current-blocks")).toHaveText(
      JSON.stringify([
        {
          id: blocks[0]?.id,
          type: "component",
          component: "BasicsV2Modal",
          props: {
            __flows: {
              id: blocks[0]?.id,
              workflowId: blocks[0]?.workflowId,
              freeOrg: false,
            },
            title: "Modal Title",
            blockState: {
              __flows: {
                id: (blocks[0]?.propertyMeta?.[0]?.value as any)?.id,
                workflowId: blocks[0]?.workflowId,
                freeOrg: false,
              },
              title: "Block State Title",
              checked2: {
                value: false,
                triggers: [],
              },
            },
          },
        },
      ]),
    );
  });
};

run("js");
run("react");
