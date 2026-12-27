import type { SdkPages } from "./parity";

/** A difference between the JavaScript and React components that we know about and accept for now. */
export interface KnownDifference {
  reason: string;
  /** State that shows it, used to check that the difference still exists */
  state: string;
  /** When to align the pages: before every comparison, or once after a step of `state` */
  when: "always" | "in the state" | `after "${string}"`;
  /** Removes this one difference from the pages, so everything else is still compared */
  align: (pages: SdkPages) => Promise<void>;
}

/** Makes a tooltip or hint of the JavaScript SDK look for its target element again */
const reconnect = ({ js }: SdkPages, tagName: "flows-base-tooltip" | "flows-base-hint") =>
  js.locator(tagName).evaluate((element) => {
    const component = element as HTMLElement & {
      connectedCallback: () => void;
      disconnectedCallback: () => void;
      firstUpdated: (changedProperties: Map<string, unknown>) => void;
      autoUpdateCleanup?: null;
      _reference: Element | null;
    };
    component.disconnectedCallback();
    component.autoUpdateCleanup = null;
    component._reference = null;
    component.connectedCallback();
    component.firstUpdated(new Map());
  });

export const KNOWN_DIFFERENCES: KnownDifference[] = [
  {
    reason: "JavaScript writes `className` in Lit templates, so these elements have no class",
    state: "tooltip, two buttons",
    when: "always",
    align: ({ js }) =>
      js.locator("[classname]").evaluateAll((elements) => {
        for (const element of elements) {
          element.setAttribute("class", element.getAttribute("classname")!);
          element.removeAttribute("classname");
        }
      }),
  },
  {
    reason: "Only React sets `data-open` on the tooltip, which animates it between tour steps",
    state: "tooltip, no buttons",
    when: "always",
    align: ({ react }) =>
      react.locator(".flows_basicsV2_tooltip_root > [data-open]").evaluateAll((elements) => {
        for (const element of elements) element.removeAttribute("data-open");
      }),
  },
  {
    reason: "JavaScript doesn't set `data-expanded` on the chevron of a checklist item",
    state: "checklist, items",
    when: "always",
    align: ({ js }) =>
      js.locator(".flows_basicsV2_floating_checklist_item_chevron").evaluateAll((elements) => {
        for (const element of elements) {
          element.removeAttribute("data-open");
          element.setAttribute(
            "data-expanded",
            element.parentElement!.getAttribute("data-expanded")!,
          );
        }
      }),
  },
  {
    reason: "JavaScript doesn't add the class of the button that completes the checklist",
    state: "checklist, completed",
    when: "always",
    align: ({ js }) =>
      js
        .locator(".flows_basicsV2_floating_checklist_completed_inner > .flows_basicsV2_button")
        .evaluateAll((elements) => {
          for (const element of elements)
            element.classList.add("flows_basicsV2_floating_checklist_completed_button");
        }),
  },
  {
    reason: "JavaScript doesn't name the button of the other option for screen readers",
    state: "survey, single-choice",
    when: "always",
    align: ({ js }) =>
      js.locator(".flows_basicsV2_survey_popover_other_option_button").evaluateAll((elements) => {
        for (const element of elements) element.setAttribute("aria-label", "Other");
      }),
  },
  {
    reason: "JavaScript adds an empty `type` to buttons that are links",
    state: "card, links",
    when: "always",
    align: ({ js }) =>
      js.locator('a[type=""]').evaluateAll((elements) => {
        for (const element of elements) element.removeAttribute("type");
      }),
  },
  {
    reason: "`placement` moves the hotspot in React and the hint next to it in JavaScript",
    state: "hint, placements",
    when: "in the state",
    align: async ({ js, react }) => {
      for (const page of [js, react])
        await page.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(`
            .flows_basicsV2_hint_hotspot { left: 600px !important; top: 300px !important; }
            .flows_basicsV2_hint_tooltip { left: 500px !important; top: 320px !important; }
          `);
          document.adoptedStyleSheets = [document.adoptedStyleSheets[0]!, sheet];
          for (const element of document.querySelectorAll(".flows_basicsV2_hint_tooltip"))
            element.removeAttribute("data-placement");
        });
    },
  },
  {
    reason: "A click outside an open hint closes it only in React",
    state: "hint, click outside",
    when: 'after "click outside"',
    align: ({ js }) =>
      js.locator(".flows_basicsV2_hint_hotspot").evaluate((element: HTMLElement) => {
        element.click();
      }),
  },
  {
    reason:
      "With `hideOnClick`, the secondary button of an item with a manual trigger closes the " +
      "checklist only in React",
    state: "checklist, hide on click",
    when: 'after "click its secondary button"',
    align: ({ js }) =>
      js
        .locator(".flows_basicsV2_floating_checklist_widget_button")
        .evaluate((element: HTMLElement) => {
          element.click();
          element.focus();
        }),
  },
  {
    reason: "JavaScript keeps the text of a freeform question in the next freeform question",
    state: "survey, questions of the same type",
    when: 'after "continue to "Second text""',
    align: ({ js }) =>
      js.locator("textarea").evaluate((element: HTMLTextAreaElement) => {
        element.value = "";
      }),
  },
  {
    reason:
      "A tour tooltip in JavaScript stays at the target element of the first tooltip of the tour",
    state: "tour tooltip, steps with different targets",
    when: 'after "continue"',
    align: (pages) => reconnect(pages, "flows-base-tooltip"),
  },
  {
    reason: "A tooltip in JavaScript loses its position when the target element is replaced",
    state: "tooltip, target appears later",
    when: 'after "replace the target"',
    align: (pages) => reconnect(pages, "flows-base-tooltip"),
  },
  {
    reason: "A hint in JavaScript has no position when the target element appears later",
    state: "hint, target appears later",
    when: 'after "add the target"',
    align: (pages) => reconnect(pages, "flows-base-hint"),
  },
  {
    reason: "A hint in JavaScript loses its position when the target element is replaced",
    state: "hint, target appears later",
    when: 'after "replace the target"',
    align: (pages) => reconnect(pages, "flows-base-hint"),
  },
  {
    reason:
      "React measures the content of checklist items only once, so it's cut off when the viewport " +
      "gets narrower",
    state: "checklist, viewport gets narrower",
    when: 'after "expand an item"',
    align: ({ react }) =>
      react.locator(".flows_basicsV2_floating_checklist_item_content").evaluateAll((elements) => {
        for (const element of elements as HTMLElement[])
          element.style.setProperty("--flows-content-height", `${element.scrollHeight}px`);
      }),
  },
];
