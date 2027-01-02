import type { Block, TourTriggerExpression } from "@flows/shared";
import type { Page } from "@playwright/test";
import { CHECKLIST, CHECKLIST_WIDGET, getState, openState } from "./component-states";
import { expect, test } from "./fixtures";
import { randomUUID } from "crypto";
import {
  getBlock,
  getSurvey,
  getTour,
  getTourStep,
  getWaitStep,
  mockBlocksEndpoint,
} from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );
});

const getCardBlock = (): Block =>
  getBlock({
    componentType: "BasicsV2Card",
    componentLibraryName: "BasicsV2",
    slottable: true,
    slotId: "my-slot",
    data: { title: "Healthy card", body: "Card body" },
  });

/** Without an overlay, because the tests click the page. */
const getComponentBlock = ({ data, ...block }: Partial<Block> & { componentType: string }): Block =>
  getBlock({ data: { title: "Title", body: "Body", hideOverlay: true, ...data }, ...block });

const getSurveyBlock = (tour_trigger: TourTriggerExpression[]): Block =>
  getSurvey(
    [{ id: randomUUID(), type: "freeform", title: "Question", description: "", optional: false }],
    {
      componentLibraryName: "BasicsV2",
      exitNodes: [],
      tour_trigger: { $and: tour_trigger },
    },
  );

const collectPageErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

// The host page keeps working and other blocks still render
const expectHealthyPage = async (page: Page, errors: string[]): Promise<void> => {
  await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
  await expect(page.locator(".flows_basicsV2_card_title")).toHaveText("Healthy card");
  // Clicking runs the click triggers of tours and surveys
  await page.getByRole("heading", { name: "heading 1" }).click();
  await page.waitForTimeout(250);
  await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
  expect(errors).toEqual([]);
};

const run = (packageName: "js" | "react") => {
  test(`${packageName} - invalid page targeting regex doesn't break the page`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Modal",
        page_targeting_operator: "regex",
        page_targeting_values: ["("],
      }),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(0);
  });

  test(`${packageName} - slow page targeting regex doesn't freeze the page`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Modal",
        page_targeting_operator: "regex",
        page_targeting_values: [
          // Backtracks for minutes on a short pathname that doesn't contain "x"
          "/" + ".*".repeat(60) + "x",
          // Takes seconds to compile or crashes the page
          "^" + "\\B(?:)".repeat(24),
          "^" + ("(|".repeat(200) + "a" + ")".repeat(200)).repeat(2) + "!",
          // Throws when it first runs
          "^" + "ab".repeat(20_000),
        ],
      }),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(0);
  });

  test(`${packageName} - many slow page targeting regexes don't freeze the page together`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      // Each regex alone takes a few milliseconds, all of them take many seconds
      ...Array.from({ length: 50 }, (_, block) =>
        getComponentBlock({
          componentType: "BasicsV2Modal",
          page_targeting_operator: "regex",
          page_targeting_values: Array.from(
            { length: 100 },
            (_value, i) => `(a{0,3}){5}[yz${String.fromCharCode(0x4e00 + block * 100 + i)}]`,
          ),
        }),
      ),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html?value=${"a".repeat(900)}`);
    await expectHealthyPage(page, errors);
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(0);
  });

  test(`${packageName} - invalid tour step page targeting regex doesn't break the page`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const tourStep = getTourStep({});
    tourStep.page_targeting_operator = "regex";
    tourStep.page_targeting_values = ["[a-"];
    await mockBlocksEndpoint(page, [getTour({ tourBlocks: [tourStep] }), getCardBlock()]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
  });

  for (const type of ["dom-element", "not-dom-element", "click"] as const) {
    test(`${packageName} - invalid ${type} selector in a tour trigger doesn't break the page`, async ({
      page,
    }) => {
      const errors = collectPageErrors(page);
      await mockBlocksEndpoint(page, [
        getTour({ tourBlocks: [getTourStep({})], tour_trigger: [{ type, value: "<invalid>" }] }),
        getCardBlock(),
      ]);
      await page.goto(`/${packageName}.html`);
      await expectHealthyPage(page, errors);
      await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(0);
    });

    test(`${packageName} - invalid ${type} selector in a survey trigger doesn't break the page`, async ({
      page,
    }) => {
      const errors = collectPageErrors(page);
      await mockBlocksEndpoint(page, [
        getSurveyBlock([{ type, value: "<invalid>" }]),
        getCardBlock(),
      ]);
      await page.goto(`/${packageName}.html`);
      await expectHealthyPage(page, errors);
      await expect(page.locator(".flows_basicsV2_survey_popover")).toHaveCount(0);
    });
  }

  for (const interaction of ["dom-element", "not-dom-element", "click"] as const) {
    test(`${packageName} - invalid selector in a tour ${interaction} wait doesn't break the page`, async ({
      page,
    }) => {
      const errors = collectPageErrors(page);
      const waitStep = getWaitStep({ interaction, element: "<invalid>" });
      await mockBlocksEndpoint(page, [
        getTour({ tourBlocks: [waitStep, getTourStep({})] }),
        getCardBlock(),
      ]);
      await page.goto(`/${packageName}.html`);
      await expectHealthyPage(page, errors);
    });
  }

  test(`${packageName} - invalid tooltip target doesn't break the page`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Tooltip",
        data: { targetElement: "<invalid>" },
      }),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
    await expect(page.locator(".flows_basicsV2_tooltip_tooltip")).toHaveCount(0);
  });

  test(`${packageName} - invalid hint target doesn't break the page`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Hint",
        data: { targetElement: "h1:unknown-pseudo" },
      }),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
    await expect(page.locator(".flows_basicsV2_hint_hotspot")).toHaveCount(0);
  });

  test(`${packageName} - component types named like object members don't break the page`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      ...[
        "constructor",
        "valueOf",
        "hasOwnProperty",
        "toString",
        "__proto__",
        "__defineGetter__",
      ].map((componentType) => getComponentBlock({ componentType })),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expectHealthyPage(page, errors);
  });

  test(`${packageName} - block data can't pass React's reserved props`, async ({ page }) => {
    const errors = collectPageErrors(page);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await mockBlocksEndpoint(page, [
      {
        ...getComponentBlock({
          componentType: "SpreadProps",
          data: {
            key: "block-key",
            ref: "block-ref",
            dangerouslySetInnerHTML: {
              __html: '<img id="injected" src="/missing.png" onerror="alert(1)">',
            },
          },
        }),
        slottable: true,
        slotId: "my-slot",
      },
      // Checklist items are passed to an item component, after the SDK's own props
      {
        ...getComponentBlock({
          componentType: "BasicsV2FloatingChecklist",
          data: {
            widgetTitle: "Checklist",
            defaultOpen: true,
            items: [
              {
                title: "Checklist item",
                description: "Item description",
                key: "item-key",
                ref: "item-ref",
                index: 5,
                toggleExpanded: "not a function",
              },
            ],
          },
        }),
        propertyMeta: [
          {
            type: "state-memory",
            key: "items.0.completed",
            value: false,
            triggers: [{ type: "manual" }],
          },
        ],
      } as Block,
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".spread-props")).toHaveCount(1);
    await page
      .locator(".flows_basicsV2_floating_checklist_item_expand_button")
      .dispatchEvent("click");
    await expect(page.getByText("Item description", { exact: true })).toBeVisible();
    await expectHealthyPage(page, errors);
    await expect(page.locator("#injected")).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });

  test(`${packageName} - block data can't replace the properties set by Flows`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const tourStep = getTourStep({
      data: { title: "Tour step", body: "", hideOverlay: true, __flows: null },
    });
    await mockBlocksEndpoint(page, [
      getComponentBlock({ componentType: "BasicsV2Modal", data: { __flows: null } }),
      getTour({ tourBlocks: [tourStep] }),
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveCount(2);
    await expectHealthyPage(page, errors);
  });

  test(`${packageName} - block data can't run as code when the checklist closes`, async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const state = getState("checklist, items");
    const code = "document.title = 'executed'";
    const blocks = state.blocks.map((block) => ({
      ...block,
      data: { ...block.data, handleClose: code, finishClosing: code },
    }));
    await openState(page, packageName, { ...state, blocks });
    await page.locator(CHECKLIST_WIDGET).click();
    await expect(page.locator(CHECKLIST)).toHaveCount(0);
    await expect(page).not.toHaveTitle("executed");
    expect(errors).toEqual([]);
  });

  // A custom component can reuse the type name of a built-in one and send data of any shape
  test(`${packageName} - malformed block data only breaks its own block`, async ({
    page,
    allowApiMismatch,
  }) => {
    allowApiMismatch("Blocks without a type must not break the other blocks", [
      "blocks[6].type",
      "blocks[7].type",
    ]);
    const errors = collectPageErrors(page);
    await mockBlocksEndpoint(page, [
      getComponentBlock({ componentType: "BasicsV2Modal", data: { title: { text: "Title" } } }),
      getComponentBlock({ componentType: "BasicsV2Modal", data: { items: [null] } }),
      getComponentBlock({ componentType: "BasicsV2Modal", data: { f__exit_nodes: "close" } }),
      getComponentBlock({
        componentType: "BasicsV2FloatingChecklist",
        data: { widgetTitle: "Checklist", items: "not a list" },
      }),
      {
        ...getComponentBlock({ componentType: "BasicsV2Modal" }),
        propertyMeta: [{ key: "primaryButton", type: "action", value: { url: "/settings" } }],
      } as Block,
      getComponentBlock({ componentType: "BasicsV2Modal", data: { title: "Healthy modal" } }),
      {
        ...getComponentBlock({ componentType: "BasicsV2Modal" }),
        type: undefined,
      } as unknown as Block,
      {
        ...getCardBlock(),
        data: { title: "Card without type" },
        type: undefined,
      } as unknown as Block,
      getCardBlock(),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
    await expect(page.locator(".flows_basicsV2_card_title")).toHaveText("Healthy card");
    await expect(
      page.locator(".flows_basicsV2_modal_title", { hasText: "Healthy modal" }),
    ).toBeVisible();
    await page.getByRole("heading", { name: "heading 1" }).click();
    await expect(page.getByRole("heading", { name: "heading 1" })).toBeVisible();
    // React catches the errors of each block in its boundary. In @flows/js a built-in component that
    // throws while rendering reports a page error, but each element renders on its own, so the other
    // blocks still work.
    if (packageName === "react") expect(errors).toEqual([]);
  });

  test(`${packageName} - modal position and size can't add classes`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Modal",
        data: {
          position: "center injected-position",
          size: "auto injected-size",
          overlay: true,
        },
      }),
    ]);
    await page.goto(`/${packageName}.html`);

    const modal = page.locator(".flows_basicsV2_modal_modal");
    await expect(modal).toBeVisible();
    await expect(page.locator(".injected-position, .injected-size")).toHaveCount(0);
    await expect(modal).toHaveClass(
      "flows_basicsV2_modal_modal flows_basicsV2_modal_center flows_basicsV2_modal_width_small",
    );
  });

  test(`${packageName} - known modal position and size set their classes`, async ({ page }) => {
    await mockBlocksEndpoint(page, [
      getComponentBlock({
        componentType: "BasicsV2Modal",
        data: { position: "bottom-right", size: "medium" },
      }),
    ]);
    await page.goto(`/${packageName}.html`);
    await expect(page.locator(".flows_basicsV2_modal_modal")).toHaveClass(
      "flows_basicsV2_modal_modal flows_basicsV2_modal_bottom-right flows_basicsV2_modal_width_medium",
    );
  });

  test(`${packageName} - buttons that open a new tab don't give it access to the page`, async ({
    page,
  }) => {
    await mockBlocksEndpoint(page, [
      {
        ...getComponentBlock({ componentType: "BasicsV2Modal" }),
        propertyMeta: [
          {
            key: "primaryButton",
            type: "action",
            value: { label: "Open docs", url: "https://example.com/docs", openInNew: true },
          },
        ],
      },
    ]);
    await page.goto(`/${packageName}.html`);
    const link = page.getByRole("link", { name: "Open docs" });
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
};

run("js");
run("react");
