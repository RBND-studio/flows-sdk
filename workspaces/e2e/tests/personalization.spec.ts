import { expect, test } from "./fixtures";
import {
  getBlock,
  getSurvey,
  getTour,
  getTourStep,
  gotoAndWaitForBlocks,
  mockBlocksEndpoint,
} from "./utils";
import type { Block, TourStep } from "@flows/shared";
import { randomUUID } from "crypto";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

interface TextProps {
  title: string;
  linkLabel?: string;
  linkUrl?: string;
}

const getModal = ({
  title,
  linkLabel = "",
  linkUrl,
  ...block
}: TextProps & Partial<Block>): Block =>
  getBlock({
    blockStateId: randomUUID(),
    data: { title },
    propertyMeta: [
      { key: "primaryButton", type: "action", value: { label: linkLabel, url: linkUrl } },
    ],
    ...block,
  });

const getModalStep = ({
  title,
  linkLabel = "",
  linkUrl,
  ...step
}: TextProps & Partial<TourStep>): TourStep =>
  getTourStep({
    data: { title },
    propertyMeta: [
      {
        key: "primaryButton",
        type: "action",
        value: { label: linkLabel, url: linkUrl, exitNode: "continue" },
      },
    ],
    ...step,
  });

const run = (packageName: string) => {
  test.describe("workflow", () => {
    test(`${packageName} - should replace with empty strings`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          title: "Hello {{ wrong_email }}, you are {{ wrong_age }} years old.",
          linkLabel: "Continue {{ wrong_email }}.",
          linkUrl: "https://example.com/{{wrong_email}}/profile",
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello , you are  years old.", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue ." })).toHaveAttribute(
        "href",
        "https://example.com//profile",
      );
    });
    test(`${packageName} - should fill with default value`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          title: "Hello {{ wrong_email | john@doe.com }}, you are {{ wrong_age | 30 }} years old.",
          linkLabel: "Continue {{ wrong_email | john@doe.com }}.",
          linkUrl: "https://example.com/{{wrong_email|john@doe.com}}/profile",
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello john@doe.com, you are 30 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue john@doe.com." })).toHaveAttribute(
        "href",
        "https://example.com/john@doe.com/profile",
      );
    });
    test(`${packageName} - should fill with user properties`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          title: "Hello {{ email }}, you are {{ age }} years old.",
          linkLabel: "Continue {{ email }}.",
          linkUrl: "https://example.com/{{email}}/profile",
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello test@flows.sh, you are 10 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue test@flows.sh." })).toHaveAttribute(
        "href",
        "https://example.com/test@flows.sh/profile",
      );
    });
    test(`${packageName} - should prioritize user properties over default value`, async ({
      page,
    }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          title: "Hello {{ email | john@doe.com }}, you are {{ age | 30 }} years old.",
          linkLabel: "Continue {{ email | john@doe.com }}.",
          linkUrl: "https://example.com/{{email|john@doe.com}}/profile",
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello test@flows.sh, you are 10 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue test@flows.sh." })).toHaveAttribute(
        "href",
        "https://example.com/test@flows.sh/profile",
      );
    });
    test(`${packageName} - should fill page targeting`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getModal({
          page_targeting_operator: "endsWith",
          page_targeting_values: ["?age={{age}}"],
          title: "Hello World!",
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeHidden();
      await page.goto(`/${packageName}.html?age=10`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill tour trigger for survey`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getSurvey(
          [
            {
              id: "1",
              type: "freeform",
              title: "My question",
              description: "My description",
              optional: true,
            },
          ],
          {
            tour_trigger: {
              $and: [
                {
                  type: "navigation",
                  operator: "endsWith",
                  values: ["?age={{age}}"],
                },
              ],
            },
          },
        ),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("My question", { exact: true })).toBeHidden();
      await page.goto(`/${packageName}.html?age=10`);
      await expect(page.getByText("My question", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill tour trigger dom element for survey`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getSurvey(
          [
            {
              id: "1",
              type: "freeform",
              title: "My question",
              description: "My description",
              optional: true,
            },
          ],
          {
            tour_trigger: {
              $and: [
                {
                  type: "click",
                  value: ".age-{{age}}",
                },
              ],
            },
          },
        ),
      ]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("My question", { exact: true })).toBeHidden();
      await page.locator(".age-10").click();
      await expect(page.getByText("My question", { exact: true })).toBeVisible();
    });
  });
  test.describe("tour", () => {
    test(`${packageName} - should replace with empty strings`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Hello {{ wrong_email }}, you are {{ wrong_age }} years old.",
              linkLabel: "Continue {{ wrong_email }}.",
              linkUrl: "https://example.com/{{wrong_email}}/profile",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello , you are  years old.", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue ." })).toHaveAttribute(
        "href",
        "https://example.com//profile",
      );
    });
    test(`${packageName} - should fill with default value`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title:
                "Hello {{ wrong_email | john@doe.com }}, you are {{ wrong_age | 30 }} years old.",
              linkLabel: "Continue {{ wrong_email | john@doe.com }}.",
              linkUrl: "https://example.com/{{wrong_email|john@doe.com}}/profile",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello john@doe.com, you are 30 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue john@doe.com." })).toHaveAttribute(
        "href",
        "https://example.com/john@doe.com/profile",
      );
    });
    test(`${packageName} - should fill with user properties`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Hello {{ email }}, you are {{ age }} years old.",
              linkLabel: "Continue {{ email }}.",
              linkUrl: "https://example.com/{{email}}/profile",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello test@flows.sh, you are 10 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue test@flows.sh." })).toHaveAttribute(
        "href",
        "https://example.com/test@flows.sh/profile",
      );
    });
    test(`${packageName} - should prioritize user properties over default value`, async ({
      page,
    }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Hello {{ email | john@doe.com }}, you are {{ age | 30 }} years old.",
              linkLabel: "Continue {{ email | john@doe.com }}.",
              linkUrl: "https://example.com/{{email|john@doe.com}}/profile",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(
        page.getByText("Hello test@flows.sh, you are 10 years old.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Continue test@flows.sh." })).toHaveAttribute(
        "href",
        "https://example.com/test@flows.sh/profile",
      );
    });
    test(`${packageName} - should fill tour wait page value`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Step 1",
              linkLabel: "Continue",
            }),
            getModalStep({
              title: "",
              tourWait: {
                interaction: "navigation",
                page: {
                  operator: "endsWith",
                  value: ["?age={{age}}"],
                },
              },
            }),
            getModalStep({
              title: "Step 3",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html?age=10`);
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      await page.getByText("Continue", { exact: true }).click();
      await expect(page.getByText("Step 3", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill tour wait element`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Step 1",
              data: { title: "Step 1", hideOverlay: true },
              linkLabel: "Continue",
              tourWait: {
                interaction: "click",
                element: ".age-{{age}}",
              },
            }),
            getModalStep({
              title: "Step 2",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Step 1", { exact: true })).toBeVisible();
      await page.locator(".age-10").click();
      await expect(page.getByText("Step 2", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill page targeting`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tourBlocks: [
            getModalStep({
              title: "Hello World!",
              page_targeting_operator: "endsWith",
              page_targeting_values: ["?age={{age}}"],
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeHidden();
      await page.goto(`/${packageName}.html?age=10`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill tour trigger navigation for tour`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tour_trigger: [
            {
              type: "navigation",
              operator: "endsWith",
              values: ["?age={{age}}"],
            },
          ],
          tourBlocks: [
            getModalStep({
              title: "Hello World!",
            }),
          ],
        }),
      ]);
      await page.goto(`/${packageName}.html`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeHidden();
      await page.goto(`/${packageName}.html?age=10`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeVisible();
    });
    test(`${packageName} - should fill tour trigger dom element for tour`, async ({ page }) => {
      await mockBlocksEndpoint(page, [
        getTour({
          tour_trigger: [
            {
              type: "click",
              value: ".age-{{age}}",
            },
          ],
          tourBlocks: [
            getModalStep({
              title: "Hello World!",
            }),
          ],
        }),
      ]);
      await gotoAndWaitForBlocks(page, `/${packageName}.html`);
      await expect(page.getByText("Hello World!", { exact: true })).toBeHidden();
      await page.locator(".age-10").click();
      await expect(page.getByText("Hello World!", { exact: true })).toBeVisible();
    });
  });
};

run("js");
run("react");
