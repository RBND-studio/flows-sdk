import type {
  ApiSurveyQuestion,
  Block,
  ChecklistPosition,
  ModalPosition,
  ModalSize,
  PropertyMeta,
  RatingDisplayType,
  SurveyPopoverPosition,
  SurveyQuestionType,
  TooltipPlacement,
  TourStep,
} from "@flows/shared";
import type { Page, WebSocketRoute } from "@playwright/test";
import { expect } from "./fixtures";
import { getBlock, getSurvey, getTour, getTourStep, mockBlocksEndpoint } from "./utils";

export interface Step {
  name: string;
  run: (page: Page) => Promise<void>;
}

/** A built-in component in one state, and what a user can do with it from there. */
export interface ComponentState {
  name: string;
  blocks: Block[];
  freeOrg?: boolean;
  viewport?: { width: number; height: number };
  /** CSS of the page around the components, for example to make room around the target element */
  pageCss?: string;
  /** Drops timers of 3 seconds and longer, so an end screen doesn't close during the comparison */
  noAutoClose?: boolean;
  /** Selector of an element that is visible once the component has rendered */
  visible: string;
  /** Each step continues where the previous one ended */
  steps?: Step[];
}

// Hides everything but the headings, which the two test pages have in common
const PAGE_CSS = `
  button:not([class]), .current-blocks, .current-slot-blocks, .workflows { display: none; }
  /* The pulse never ends, it stays at its first frame */
  .flows_basicsV2_hint_hotspot::after { animation-play-state: paused !important; }
`;

/** Opens the test page of an SDK with the blocks of the state and waits until they render. */
export const openState = async (
  page: Page,
  sdk: "js" | "react",
  { blocks, freeOrg, viewport, pageCss = "", noAutoClose, visible }: ComponentState,
  onWebSocket: (ws: WebSocketRoute) => void = () => {},
): Promise<void> => {
  await page.routeWebSocket((url) => url.pathname === "/ws/sdk/block-updates", onWebSocket);
  await page.addInitScript((css) => {
    sessionStorage.setItem("flows-debug-enabled", "false");
    // A constructed stylesheet, the CSP of the test app blocks <style> elements
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [sheet];
  }, PAGE_CSS + pageCss);
  if (noAutoClose)
    await page.addInitScript(() => {
      const original = window.setTimeout.bind(window);
      window.setTimeout = ((callback: () => void, delay = 0) =>
        delay < 3000 ? original(callback, delay) : 0) as typeof window.setTimeout;
    });
  if (viewport) await page.setViewportSize(viewport);
  await mockBlocksEndpoint(page, blocks, { free_org: freeOrg });
  // WebKit can start the SDK before it applies reset.css. A component that renders then measures and
  // scrolls to elements with other sizes.
  await page.route("**/v2/sdk/blocks", async (route) => {
    await page.waitForLoadState();
    await route.fallback();
  });
  await page.goto(`/${sdk}.html?noCurrentBlocks=true`);
  await expect(page.locator(visible).first()).toBeVisible();
};

export const HOTSPOT = ".flows_basicsV2_hint_hotspot";
export const HINT = ".flows_basicsV2_hint_tooltip";
export const TOOLTIP = ".flows_basicsV2_tooltip_tooltip";
export const MODAL = ".flows_basicsV2_modal_modal";
export const CARD = ".flows_basicsV2_card";
export const CHECKLIST = ".flows_basicsV2_floating_checklist_popover";
export const CHECKLIST_WIDGET = ".flows_basicsV2_floating_checklist_widget_button";
export const SURVEY = ".flows_basicsV2_survey_popover";

const NARROW = { width: 360, height: 640 };
/** Room for a tooltip on every side of the heading */
const CENTERED_TARGET = "body { padding: 280px 520px; } h1 { width: 200px; }";

const BODY = 'Body with <strong>bold text</strong> and a <a href="https://example.com">link</a>.';
const LONG_TITLE = "A long title that has to wrap to the next line in every component";
const LONG_BODY =
  "<p>The first paragraph is long enough to wrap to several lines, so it shows how the text is " +
  "laid out next to the other parts of the component.</p>" +
  `<ul><li>First item</li><li>${"long".repeat(16)}</li></ul>`;

const action = (key: string, label: string, value: { url?: string } = {}): PropertyMeta => ({
  type: "action",
  key,
  value: { label, ...value },
});
const primaryButton: PropertyMeta = {
  type: "action",
  key: "primaryButton",
  value: { label: "Continue", exitNode: "continue" },
};
const secondaryButton: PropertyMeta = {
  type: "action",
  key: "secondaryButton",
  value: { label: "Close", exitNode: "close" },
};
const LINK_BUTTONS: PropertyMeta[] = [
  {
    type: "action",
    key: "primaryButton",
    value: { label: "Open docs", url: "https://example.com/docs", openInNew: true },
  },
  action("secondaryButton", "Another page", { url: "/another-page" }),
];
const LONG_BUTTONS: PropertyMeta[] = [
  action("primaryButton", "Continue to the next step"),
  action("secondaryButton", "Remind me about this later"),
];
const BUTTONS = [primaryButton, secondaryButton];
/** Without an exit node, so a click doesn't close the block */
const ITEM_BUTTONS = [action("primaryButton", "Start"), action("secondaryButton", "Later")];

type Properties = Record<string, unknown> & { propertyMeta?: PropertyMeta[] };

const component =
  (componentType: string, defaults: Record<string, unknown>, block: Partial<Block> = {}) =>
  ({ propertyMeta = [], ...data }: Properties = {}): Block =>
    getBlock({
      componentType,
      componentLibraryName: "BasicsV2",
      exitNodes: ["continue", "close", "complete"],
      data: { title: "Title", body: BODY, ...defaults, ...data },
      propertyMeta,
      ...block,
    });

const SLOT = { slottable: true, slotId: "my-slot" };
const card = component("BasicsV2Card", {}, SLOT);
const modal = component("BasicsV2Modal", {});
const tooltip = component("BasicsV2Tooltip", { targetElement: "h1" });
const hint = component("BasicsV2Hint", { targetElement: "h1" });

const tourStep =
  (componentType: string, defaults: Record<string, unknown>, step: Partial<TourStep> = {}) =>
  ({ propertyMeta, ...data }: Properties = {}): TourStep =>
    getTourStep({
      componentType,
      componentLibraryName: "BasicsV2",
      data: { title: "Step", body: BODY, dismissible: true, ...defaults, ...data },
      ...(propertyMeta && { propertyMeta }),
      ...step,
    });

const tourCard = tourStep("BasicsV2Card", {}, SLOT);
const tourModal = tourStep("BasicsV2Modal", {});
const tourTooltip = tourStep("BasicsV2Tooltip", { targetElement: "h1" });
const tourHint = tourStep("BasicsV2Hint", { targetElement: "h1" });

/** Three steps, opened at the second one, so the dots before and after the active one show too */
const tour = (step: (properties?: Properties) => TourStep, properties: Properties = {}): Block =>
  getTour({
    tourBlocks: [
      step({ title: "First step" }),
      step({ title: "Second step", ...properties }),
      step({ title: "Last step" }),
    ],
    currentTourIndex: 1,
  });

const NO_BUTTONS = { propertyMeta: [], hideProgress: true, dismissible: false };

const checklistItem = (
  index: number,
  { completed = false, buttons = [] }: { completed?: boolean; buttons?: PropertyMeta[] } = {},
): PropertyMeta[] => [
  {
    type: "state-memory",
    key: `items.${index}.completed`,
    value: completed,
    triggers: [{ type: "manual" }],
  },
  ...buttons.map((button) => ({ ...button, key: `items.${index}.${button.key}` })),
];

const checklist = ({ propertyMeta, ...data }: Properties = {}): Block =>
  getBlock({
    componentType: "BasicsV2FloatingChecklist",
    componentLibraryName: "BasicsV2",
    exitNodes: ["complete", "close"],
    data: {
      widgetTitle: "Get started",
      popupTitle: "Welcome",
      popupDescription: BODY,
      completedTitle: "All done",
      completedDescription: "You finished every item.",
      items: [
        { title: "First item", description: BODY },
        { title: "Second item", description: "Description of the second item" },
        { title: "Third item", description: "" },
      ],
      ...data,
    },
    propertyMeta: propertyMeta ?? [
      ...checklistItem(0, { buttons: ITEM_BUTTONS }),
      ...checklistItem(1, { completed: true }),
      ...checklistItem(2),
      { type: "action", key: "skipButton", value: { label: "Skip", exitNode: "close" } },
      { type: "action", key: "completedButton", value: { label: "Finish", exitNode: "complete" } },
    ],
  });

const COMPLETED_CHECKLIST: Properties = {
  defaultOpen: true,
  propertyMeta: [
    ...[0, 1, 2].flatMap((index) => checklistItem(index, { completed: true })),
    { type: "action", key: "completedButton", value: { label: "Finish", exitNode: "complete" } },
  ],
};

let questionCount = 0;
const question = (
  type: SurveyQuestionType,
  properties: Partial<ApiSurveyQuestion> = {},
): ApiSurveyQuestion => ({
  id: `question-${++questionCount}`,
  type,
  title: "What do you think?",
  description: BODY,
  optional: false,
  ...properties,
});

const survey = (questions: ApiSurveyQuestion[], data: Record<string, unknown> = {}): Block =>
  getSurvey(questions, {
    componentLibraryName: "BasicsV2",
    data: { dismissible: true, ...data },
  });

const OPTIONS = [
  { id: "option-1", label: "First option" },
  { id: "option-2", label: "Second option" },
];
const BOUND_LABELS = { lowerBoundLabel: "Not at all", upperBoundLabel: "Very much" };

const item = (page: Page, title: string) => page.getByRole("button", { name: title });
const option = (page: Page, label: string) => page.locator("button", { hasText: label });
const click = (selector: string) => (page: Page) => page.locator(selector).click();
const hover = (selector: string) => (page: Page) => page.locator(selector).hover();
const press = (key: string) => (page: Page) => page.keyboard.press(key);
/** The bottom left corner, away from every component that isn't placed there */
const clickOutside = async (page: Page): Promise<void> => {
  const { height } = page.viewportSize()!;
  await page.mouse.click(4, height - 4);
};

const openHints = (count = 1): Step => ({
  name: "open",
  run: async (page) => {
    await expect(page.locator(HOTSPOT)).toHaveCount(count);
    // Hints overlap, a pointer click could land on another one
    await page.locator(HOTSPOT).evaluateAll((elements) => {
      for (const element of elements) (element as HTMLElement).click();
    });
    await expect(page.locator(HINT)).toHaveCount(count);
  },
});

const hoverButton = (variant: string): Step => ({
  name: `hover the ${variant} button`,
  run: hover(`.flows_basicsV2_button_${variant}`),
});
const hoverClose: Step = {
  name: "hover the close button",
  run: hover(".flows_basicsV2_iconButton"),
};
const pressEscape: Step = { name: "press Escape", run: press("Escape") };
const clickAway: Step = { name: "click outside", run: clickOutside };
const tabThrough = (count: number): Step[] =>
  Array.from({ length: count }, (_, index) => ({
    name: `press Tab ${index + 1}`,
    run: press("Tab"),
  }));
const closeWithButton = (selector: string): Step => ({
  name: "close with the close button",
  run: async (page) => {
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    await expect(page.locator(selector)).toHaveCount(0);
  },
});

/** The same content in a component and in its tour version */
const getSharedStates = ({
  name,
  get,
  getStep,
  visible,
  open = [],
}: {
  name: string;
  get: (properties?: Properties) => Block;
  getStep: (properties?: Properties) => TourStep;
  visible: string;
  open?: Step[];
}): ComponentState[] => {
  const ready = open.length ? HOTSPOT : visible;
  return [
    { name: `${name}, no buttons`, blocks: [get()], visible: ready, steps: open },
    {
      name: `${name}, one button`,
      blocks: [get({ dismissible: true, propertyMeta: [primaryButton] })],
      visible: ready,
      steps: open,
    },
    {
      name: `${name}, two buttons`,
      blocks: [get({ dismissible: true, propertyMeta: BUTTONS })],
      visible: ready,
      steps: [...open, hoverButton("primary"), hoverButton("secondary"), hoverClose],
    },
    {
      name: `${name}, links`,
      blocks: [get({ propertyMeta: LINK_BUTTONS })],
      visible: ready,
      steps: open,
    },
    {
      name: `${name}, long text`,
      blocks: [
        get({
          title: LONG_TITLE,
          body: LONG_BODY,
          dismissible: true,
          propertyMeta: LONG_BUTTONS,
        }),
      ],
      visible: ready,
      steps: open,
    },
    {
      name: `${name}, narrow viewport`,
      viewport: NARROW,
      blocks: [
        get({
          title: LONG_TITLE,
          body: LONG_BODY,
          dismissible: true,
          propertyMeta: LONG_BUTTONS,
        }),
      ],
      visible: ready,
      steps: open,
    },
    {
      name: `${name}, branding`,
      freeOrg: true,
      blocks: [get({ propertyMeta: BUTTONS })],
      visible: ready,
      steps: [
        ...open,
        { name: "hover the branding", run: hover(".flows_basicsV2_branding_button") },
      ],
    },
    {
      name: `${name}, branding without buttons`,
      freeOrg: true,
      blocks: [get()],
      visible: ready,
      steps: open,
    },
    { name: `tour ${name}`, blocks: [tour(getStep)], visible: ready, steps: open },
    {
      name: `tour ${name}, only dots`,
      blocks: [tour(getStep, { propertyMeta: [] })],
      visible: ready,
      steps: open,
    },
    {
      name: `tour ${name}, no dots`,
      blocks: [tour(getStep, { hideProgress: true })],
      visible: ready,
      steps: open,
    },
    {
      name: `tour ${name}, no dots or buttons`,
      blocks: [tour(getStep, NO_BUTTONS)],
      visible: ready,
      steps: open,
    },
    {
      name: `tour ${name}, narrow viewport`,
      viewport: NARROW,
      blocks: [tour(getStep, { title: LONG_TITLE, body: LONG_BODY, propertyMeta: LONG_BUTTONS })],
      visible: ready,
      steps: open,
    },
    {
      name: `tour ${name}, branding`,
      freeOrg: true,
      blocks: [tour(getStep)],
      visible: ready,
      steps: open,
    },
    {
      name: `${name}, keyboard`,
      blocks: [get({ dismissible: true, propertyMeta: BUTTONS })],
      visible: ready,
      steps: [...open, ...tabThrough(6), pressEscape],
    },
    {
      name: `${name}, click outside`,
      blocks: [get({ dismissible: true, propertyMeta: BUTTONS })],
      visible: ready,
      steps: [...open, clickAway],
    },
    {
      name: `${name}, close`,
      blocks: [get({ dismissible: true })],
      visible: ready,
      steps: [...open, closeWithButton(visible)],
    },
    {
      name: `tour ${name}, close`,
      blocks: [tour(getStep)],
      visible: ready,
      steps: [...open, closeWithButton(visible)],
    },
    {
      name: `tour ${name}, steps`,
      blocks: [tour(getStep)],
      visible: ready,
      steps: [
        ...open,
        {
          name: "previous",
          run: async (page) => {
            await page.getByRole("button", { name: "Previous" }).click();
            await expect(page.getByText("Second step")).toHaveCount(0);
          },
        },
        ...open,
        {
          name: "continue",
          run: async (page) => {
            await page.getByRole("button", { name: "Continue" }).click();
            await expect(page.getByText("First step")).toHaveCount(0);
          },
        },
      ],
    },
  ];
};

const MODAL_POSITIONS: Record<ModalPosition, true> = {
  center: true,
  top: true,
  bottom: true,
  left: true,
  right: true,
  "top-left": true,
  "top-right": true,
  "bottom-left": true,
  "bottom-right": true,
};
const MODAL_SIZES: Record<ModalSize, true> = { small: true, medium: true, auto: true };
const PLACEMENTS: Record<TooltipPlacement, true> = {
  top: true,
  right: true,
  bottom: true,
  left: true,
  "top-start": true,
  "right-start": true,
  "bottom-start": true,
  "left-start": true,
  "top-end": true,
  "right-end": true,
  "bottom-end": true,
  "left-end": true,
};
const CORNERS: Record<ChecklistPosition | SurveyPopoverPosition, true> = {
  "top-left": true,
  "top-right": true,
  "bottom-left": true,
  "bottom-right": true,
};
const RATINGS: Record<RatingDisplayType, Partial<ApiSurveyQuestion>> = {
  numbers: { minValue: 0, maxValue: 10, ...BOUND_LABELS },
  stars: { minValue: 1, maxValue: 5 },
  emojis: { minValue: 1, maxValue: 5, ...BOUND_LABELS },
};
const placementGroups = (["", "-start", "-end"] as const).map((suffix) => ({
  suffix,
  placements: Object.keys(PLACEMENTS).filter((placement) =>
    suffix ? placement.endsWith(suffix) : !placement.includes("-"),
  ),
}));

const cardStates: ComponentState[] = [
  ...getSharedStates({ name: "card", get: card, getStep: tourCard, visible: CARD }),
  {
    name: "card, widths",
    blocks: ["", "0", "240", "20rem", "50%"].map((width) => card({ title: width, width })),
    visible: CARD,
  },
];

const modalStates: ComponentState[] = [
  ...getSharedStates({ name: "modal", get: modal, getStep: tourModal, visible: MODAL }),
  {
    name: "modal, positions",
    blocks: Object.keys(MODAL_POSITIONS).map((position) =>
      modal({ title: position, position, hideOverlay: true }),
    ),
    visible: MODAL,
  },
  ...Object.keys(MODAL_SIZES).map((size) => ({
    name: `modal, size ${size}`,
    blocks: [modal({ size, propertyMeta: BUTTONS })],
    visible: MODAL,
  })),
];

/** Adds, replaces or moves an element that isn't part of the test page */
const setTarget =
  (left: number, { replace = false } = {}) =>
  (page: Page) =>
    page.evaluate(
      ([x, shouldReplace]) => {
        if (shouldReplace) document.querySelector("#target")?.remove();
        const target =
          document.querySelector<HTMLElement>("#target") ?? document.createElement("div");
        target.id = "target";
        target.textContent = "Target";
        target.style.position = "absolute";
        target.style.top = "240px";
        target.style.left = `${x}px`;
        if (!target.isConnected) document.body.append(target);
      },
      [left, replace] as const,
    );

/** Tooltips and hints follow their target element */
const getTargetStates = ({
  name,
  get,
  getStep,
  visible,
}: {
  name: string;
  get: (properties?: Properties) => Block;
  getStep: (properties?: Properties) => TourStep;
  visible: string;
}): ComponentState[] => {
  const waitForComponent = (run: (page: Page) => Promise<void>) => async (page: Page) => {
    await run(page);
    await expect(page.locator(visible)).toBeVisible();
  };
  return [
    {
      name: `${name}, target moves`,
      blocks: [get()],
      visible,
      steps: [
        {
          name: "move the target",
          run: (page) =>
            page.locator("h1").evaluate((element) => {
              element.style.margin = "200px 0 0 300px";
              element.style.width = "200px";
            }),
        },
      ],
    },
    {
      name: `${name}, target appears later`,
      // The card shows when the SDK has rendered its blocks
      blocks: [get({ targetElement: "#target" }), card()],
      visible: CARD,
      steps: [
        { name: "add the target", run: waitForComponent(setTarget(300)) },
        { name: "move the target", run: setTarget(600) },
        { name: "replace the target", run: waitForComponent(setTarget(900, { replace: true })) },
        {
          name: "remove the target",
          run: async (page) => {
            await page.locator("#target").evaluate((element) => {
              element.remove();
            });
            await expect(page.locator(visible)).toHaveCount(0);
          },
        },
      ],
    },
    {
      name: `tour ${name}, steps with different targets`,
      blocks: [
        getTour({
          tourBlocks: [
            getStep({ title: "First step", targetElement: "h1" }),
            getStep({ title: "Second step", targetElement: "h2" }),
          ],
        }),
      ],
      visible,
      steps: [
        ...(visible === HOTSPOT ? [openHints()] : []),
        {
          name: "continue",
          run: async (page) => {
            await page.getByRole("button", { name: "Continue" }).click();
            await expect(page.getByText("First step")).toHaveCount(0);
            await expect(page.locator(visible)).toBeVisible();
          },
        },
      ],
    },
  ];
};

const tooltipStates: ComponentState[] = [
  ...getTargetStates({ name: "tooltip", get: tooltip, getStep: tourTooltip, visible: TOOLTIP }),
  ...getSharedStates({ name: "tooltip", get: tooltip, getStep: tourTooltip, visible: TOOLTIP }),
  ...placementGroups.map(({ suffix, placements }) => ({
    name: `tooltip, placements${suffix && ` ${suffix.slice(1)}`}`,
    pageCss: CENTERED_TARGET,
    blocks: placements.map((placement) =>
      tooltip({ title: placement, placement, hideOverlay: true }),
    ),
    visible: TOOLTIP,
  })),
  {
    name: "tooltip, no room on the preferred side",
    blocks: [tooltip({ placement: "top" })],
    visible: TOOLTIP,
  },
  {
    name: "tooltip, scrolls to the target",
    pageCss: "body { padding: 2000px 40px; }",
    blocks: [tooltip({ scrollPosition: "center" })],
    visible: TOOLTIP,
  },
];

const hintStates: ComponentState[] = [
  ...getTargetStates({ name: "hint", get: hint, getStep: tourHint, visible: HOTSPOT }),
  { name: "hint, closed", blocks: [hint()], visible: HOTSPOT },
  ...getSharedStates({
    name: "hint",
    get: hint,
    getStep: tourHint,
    visible: HINT,
    open: [openHints()],
  }),
  {
    name: "hint, placements",
    pageCss: CENTERED_TARGET,
    blocks: Object.keys(PLACEMENTS).map((placement) => hint({ title: placement, placement })),
    visible: HOTSPOT,
    steps: [openHints(Object.keys(PLACEMENTS).length)],
  },
  {
    name: "hint, offset",
    blocks: [hint({ offsetX: 40, offsetY: -12 })],
    visible: HOTSPOT,
    steps: [openHints()],
  },
  {
    name: "hint, close with the hotspot",
    blocks: [hint({ propertyMeta: BUTTONS })],
    visible: HOTSPOT,
    steps: [
      ...tabThrough(1),
      { name: "open with Enter", run: press("Enter") },
      {
        name: "close with Enter",
        run: async (page) => {
          await page.keyboard.press("Enter");
          await expect(page.locator(HINT)).toHaveCount(0);
        },
      },
    ],
  },
];

const checklistStates: ComponentState[] = [
  {
    name: "checklist, viewport gets narrower",
    blocks: [checklist({ defaultOpen: true })],
    visible: CHECKLIST,
    steps: [
      {
        name: "narrow the viewport",
        run: (page) => page.setViewportSize({ width: 240, height: 720 }),
      },
      { name: "expand an item", run: (page) => item(page, "First item").click() },
      {
        name: "widen the viewport",
        run: (page) => page.setViewportSize({ width: 1280, height: 720 }),
      },
    ],
  },
  {
    name: "checklist, closed",
    blocks: Object.keys(CORNERS).map((position) => checklist({ position, widgetTitle: position })),
    visible: CHECKLIST_WIDGET,
    steps: [{ name: "hover", run: (page) => page.locator(CHECKLIST_WIDGET).first().hover() }],
  },
  ...(["top", "bottom"] as const).map((side) => ({
    name: `checklist, open at the ${side}`,
    blocks: ["left", "right"].map((align) =>
      checklist({ position: `${side}-${align}`, defaultOpen: true }),
    ),
    visible: CHECKLIST,
  })),
  {
    name: "checklist, items",
    blocks: [checklist({ defaultOpen: true })],
    visible: CHECKLIST,
    steps: [
      { name: "hover an item", run: (page) => item(page, "Second item").hover() },
      { name: "expand an item", run: (page) => item(page, "First item").click() },
      { name: "expand another item", run: (page) => item(page, "Second item").click() },
      { name: "collapse the item", run: (page) => item(page, "Second item").click() },
    ],
  },
  {
    name: "checklist, complete an item",
    blocks: [checklist({ defaultOpen: true })],
    visible: CHECKLIST,
    steps: [
      { name: "expand an item", run: (page) => item(page, "First item").click() },
      {
        name: "click its primary button",
        run: (page) => page.getByRole("button", { name: "Start", exact: true }).click(),
      },
    ],
  },
  {
    name: "checklist, hide on click",
    blocks: [checklist({ defaultOpen: true, hideOnClick: true })],
    visible: CHECKLIST,
    steps: [
      { name: "expand an item", run: (page) => item(page, "First item").click() },
      {
        name: "click its secondary button",
        run: (page) => page.getByRole("button", { name: "Later" }).click(),
      },
    ],
  },
  {
    name: "checklist, completed",
    blocks: [checklist(COMPLETED_CHECKLIST)],
    visible: CHECKLIST,
    steps: [
      {
        name: "click the completed button",
        run: async (page) => {
          await page.getByRole("button", { name: "Finish" }).click();
          await expect(page.locator(CHECKLIST)).toHaveCount(0);
        },
      },
    ],
  },
  {
    name: "checklist, no texts or buttons",
    blocks: [
      checklist({
        defaultOpen: true,
        popupTitle: "",
        popupDescription: "",
        items: [{ title: "Only item", description: "" }],
        propertyMeta: checklistItem(0),
      }),
    ],
    visible: CHECKLIST,
  },
  ...[undefined, NARROW].map((viewport) => ({
    name: `checklist, long text${viewport ? " in a narrow viewport" : ""}`,
    viewport,
    freeOrg: true,
    blocks: [
      checklist({
        defaultOpen: true,
        popupTitle: LONG_TITLE,
        popupDescription: LONG_BODY,
        items: Array.from({ length: 12 }, (_, index) => ({
          title: `${index + 1}. ${LONG_TITLE}`,
          description: LONG_BODY,
        })),
        propertyMeta: Array.from({ length: 12 }, (_, index) =>
          checklistItem(index, { buttons: index ? [] : LONG_BUTTONS }),
        ).flat(),
      }),
    ],
    visible: CHECKLIST,
    steps: [
      {
        name: "expand an item",
        run: (page: Page) => item(page, "1. A long title").first().click(),
      },
    ],
  })),
  {
    name: "checklist, keyboard",
    blocks: [checklist()],
    visible: CHECKLIST_WIDGET,
    steps: [
      ...tabThrough(1),
      { name: "open with Enter", run: press("Enter") },
      ...tabThrough(2),
      { name: "expand with Space", run: press("Space") },
      ...tabThrough(3),
      pressEscape,
      clickAway,
      { name: "click the widget", run: click(CHECKLIST_WIDGET) },
    ],
  },
];

const selectOther: Step[] = [
  {
    name: "select the other option",
    run: async (page) => {
      await page.locator(".flows_basicsV2_survey_popover_other_option_button").click();
      await expect(page.getByPlaceholder("Other")).toBeFocused();
    },
  },
  { name: "type another answer", run: (page) => page.keyboard.type("My answer") },
];
const selectOptions: Step[] = [
  { name: "hover an option", run: (page) => option(page, "First option").hover() },
  { name: "select an option", run: (page) => option(page, "First option").click() },
  { name: "select another option", run: (page) => option(page, "Second option").click() },
];

/**
 * The hover is a step of its own: React replaces the star under the pointer, and WebKit drops a click
 * when that happens between pressing and releasing the button.
 */
const rate = (index: number): Step[] => [
  { name: "hover a value", run: (page) => page.getByRole("radio").nth(index).hover() },
  { name: "select the value", run: (page) => page.getByRole("radio").nth(index).click() },
];

/** Every question type. TypeScript asks for a state when the API gets a new one. */
const QUESTIONS: Record<SurveyQuestionType, { questions: ApiSurveyQuestion[]; steps?: Step[] }[]> =
  {
    freeform: [
      {
        questions: [question("freeform", { textPlaceholder: "Your answer" })],
        steps: [
          { name: "hover the field", run: hover("textarea") },
          { name: "focus the field", run: click("textarea") },
          { name: "type an answer", run: (page) => page.keyboard.type("My answer") },
        ],
      },
    ],
    rating: Object.entries(RATINGS).map(([displayType, properties]) => ({
      questions: [question("rating", { displayType, ...properties })],
      steps: rate(3),
    })),
    "single-choice": [
      {
        questions: [question("single-choice", { options: OPTIONS, otherOption: true })],
        steps: [...selectOptions, ...selectOther],
      },
    ],
    "multiple-choice": [
      {
        questions: [question("multiple-choice", { options: OPTIONS, otherOption: true })],
        steps: [...selectOptions, ...selectOther],
      },
    ],
    link: [
      { questions: [question("link", { linkLabel: "Read more", url: "https://example.com" })] },
      { questions: [question("link", { linkLabel: "Got it" })] },
    ],
    "end-screen": [
      { questions: [question("end-screen", { linkLabel: "Close" })] },
      {
        questions: [
          question("end-screen", {
            linkLabel: "Docs",
            url: "https://example.com",
            openInNew: true,
          }),
        ],
      },
    ],
  };

const nextQuestion = (title: string): Step => ({
  name: `continue to "${title}"`,
  run: async (page) => {
    await page.locator(".flows_basicsV2_survey_popover_submit").click();
    await expect(page.getByText(title)).toBeVisible();
  },
});

const surveyStates: ComponentState[] = [
  ...Object.entries(QUESTIONS).flatMap(([type, variants]) =>
    variants.map(({ questions, steps }, index) => ({
      name: `survey, ${type}${index ? ` ${index + 1}` : ""}`,
      blocks: [survey(questions)],
      visible: SURVEY,
      steps,
    })),
  ),
  {
    name: "survey, positions",
    blocks: Object.keys(CORNERS).map((position) =>
      survey([question("link", { title: position, linkLabel: "Open" })], { position }),
    ),
    visible: SURVEY,
  },
  {
    name: "survey, long text in a narrow viewport",
    viewport: NARROW,
    freeOrg: true,
    blocks: [
      survey([
        question("multiple-choice", {
          title: LONG_TITLE,
          description: LONG_BODY,
          options: [{ id: "option", label: LONG_TITLE }],
        }),
      ]),
    ],
    visible: SURVEY,
  },
  {
    name: "survey, not dismissible",
    freeOrg: true,
    blocks: [
      survey([question("freeform", { description: "", optional: true })], { dismissible: false }),
    ],
    visible: SURVEY,
  },
  {
    name: "survey, questions of the same type",
    blocks: [
      survey([
        question("freeform", { title: "First text" }),
        question("freeform", { title: "Second text" }),
        question("rating", { title: "First rating", displayType: "stars" }),
        question("rating", { title: "Second rating", displayType: "stars" }),
        question("end-screen", { title: "Thank you", linkLabel: "Close" }),
      ]),
    ],
    visible: SURVEY,
    steps: [
      { name: "type an answer", run: (page) => page.locator("textarea").fill("My answer") },
      nextQuestion("Second text"),
      { name: "type another answer", run: (page) => page.locator("textarea").fill("More") },
      nextQuestion("First rating"),
      ...rate(1),
      nextQuestion("Second rating"),
      ...rate(3),
      nextQuestion("Thank you"),
      {
        name: "close the end screen",
        run: async (page) => {
          await page.getByRole("button", { name: "Close", exact: true }).click();
          await expect(page.locator(SURVEY)).toHaveCount(0);
        },
      },
    ],
  },
  {
    name: "survey, proceeds after an answer",
    blocks: [
      survey(
        [
          question("single-choice", { title: "First choice", options: OPTIONS }),
          question("rating", { title: "Last rating", displayType: "numbers" }),
        ],
        { autoProceedAfterAnswer: true },
      ),
    ],
    visible: SURVEY,
    steps: [
      {
        name: "select an option",
        run: async (page) => {
          await option(page, "First option").click();
          await expect(page.getByText("Last rating")).toBeVisible();
        },
      },
    ],
  },
  {
    name: "survey, keyboard",
    blocks: [survey([question("single-choice", { options: OPTIONS, otherOption: true })])],
    visible: SURVEY,
    steps: [
      ...tabThrough(2),
      { name: "select with Space", run: press("Space") },
      { name: "press ArrowDown", run: press("ArrowDown") },
      ...tabThrough(4),
      pressEscape,
      clickAway,
    ],
  },
  {
    name: "survey, end screen with a progress bar",
    // Fills the bar at once
    pageCss:
      ".flows_basicsV2_survey_popover_progress_bar_fill { animation-duration: 1ms !important; }",
    noAutoClose: true,
    blocks: [survey([question("end-screen")], { autoCloseAfterSubmit: true })],
    visible: SURVEY,
  },
  {
    name: "survey, close",
    blocks: [survey([question("freeform")])],
    visible: SURVEY,
    steps: [closeWithButton(SURVEY)],
  },
];

const mixedTour: ComponentState = {
  name: "tour, a different component in every step",
  blocks: [
    getTour({
      tourBlocks: [
        tourModal({ title: "Modal step" }),
        tourTooltip({ title: "Tooltip step" }),
        tourCard({ title: "Card step" }),
      ],
    }),
  ],
  visible: MODAL,
  steps: ["Tooltip step", "Card step"].map((title) => ({
    name: `continue to "${title}"`,
    run: async (page) => {
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByText(title)).toBeVisible();
    },
  })),
};

/** Source folders and names of the components that the states render */
export const getComponentNames = (states: ComponentState[]): string[] => {
  const names = states
    .flatMap(({ blocks }) => blocks)
    .flatMap((block) => {
      if (block.type === "survey") return `survey-components/${block.componentType}`;
      if (block.type === "component") return `components/${block.componentType}`;
      return block.tourBlocks!.map((step) => `tour-components/${step.componentType}`);
    });
  return Array.from(new Set(names)).sort();
};

export const COMPONENT_STATES: ComponentState[] = [
  mixedTour,
  ...cardStates,
  ...modalStates,
  ...tooltipStates,
  ...hintStates,
  ...checklistStates,
  ...surveyStates,
];

export const getState = (name: string): ComponentState => {
  const state = COMPONENT_STATES.find((item) => item.name === name);
  if (!state) throw new Error(`There is no state "${name}"`);
  return state;
};
