import { COMPONENT_STATES, getComponentNames, getState, openState } from "../component-states";
import { expect, test } from "../fixtures";
import { waitForAnimations } from "../utils";

interface Screenshot {
  state: string;
  /** Last step before the picture, every step by default. "start" takes none. */
  step?: string;
  dark?: boolean;
  /** 800 × 600 by default, or what the state asks for */
  viewport?: { width: number; height: number };
}

const WIDE = { width: 1280, height: 720 };

/**
 * Pictures of every built-in component. One SDK is enough, sdk-parity.spec.ts compares the other one
 * with it. Keep one picture per thing to look at, each of them has to be reviewed after a change.
 */
const SCREENSHOTS: Record<string, Screenshot> = {
  card: { state: "card, two buttons", step: "start" },
  "card-no-buttons": { state: "card, no buttons" },
  "card-long-text": { state: "card, narrow viewport" },
  "card-branding": { state: "card, branding", step: "start" },
  "card-dark": { state: "card, two buttons", step: "start", dark: true },
  "card-tour": { state: "tour card" },

  modal: { state: "modal, two buttons", step: "start" },
  "modal-no-buttons": { state: "modal, no buttons" },
  "modal-long-text": { state: "modal, long text" },
  "modal-narrow": { state: "modal, narrow viewport" },
  "modal-branding": { state: "modal, branding", step: "start" },
  "modal-dark": { state: "modal, two buttons", step: "start", dark: true },
  "modal-tour": { state: "tour modal" },
  "modal-positions": { state: "modal, positions", viewport: WIDE },

  tooltip: { state: "tooltip, two buttons", step: "start" },
  "tooltip-no-buttons": { state: "tooltip, no buttons" },
  "tooltip-long-text": { state: "tooltip, narrow viewport" },
  "tooltip-branding": { state: "tooltip, branding", step: "start" },
  "tooltip-dark": { state: "tooltip, two buttons", step: "start", dark: true },
  "tooltip-tour": { state: "tour tooltip" },
  "tooltip-placements": { state: "tooltip, placements", viewport: WIDE },

  "hint-closed": { state: "hint, closed" },
  hint: { state: "hint, two buttons", step: "open" },
  "hint-long-text": { state: "hint, narrow viewport" },
  "hint-branding": { state: "hint, branding", step: "open" },
  "hint-dark": { state: "hint, two buttons", step: "open", dark: true },
  "hint-tour": { state: "tour hint" },

  "checklist-closed": { state: "checklist, closed", step: "start" },
  checklist: { state: "checklist, items", step: "expand an item" },
  "checklist-completed": { state: "checklist, completed", step: "start" },
  "checklist-long-text": { state: "checklist, long text in a narrow viewport" },
  "checklist-dark": { state: "checklist, items", step: "expand an item", dark: true },

  "survey-freeform": { state: "survey, freeform", step: "start" },
  "survey-freeform-answered": { state: "survey, freeform" },
  "survey-rating-numbers": { state: "survey, rating" },
  "survey-rating-stars": { state: "survey, rating 2" },
  "survey-rating-emojis": { state: "survey, rating 3" },
  "survey-single-choice": { state: "survey, single-choice", step: "select an option" },
  "survey-single-choice-other": { state: "survey, single-choice" },
  "survey-multiple-choice": { state: "survey, multiple-choice" },
  "survey-link": { state: "survey, link" },
  "survey-end-screen": { state: "survey, end-screen" },
  "survey-end-screen-closing": { state: "survey, end screen with a progress bar" },
  "survey-long-text": { state: "survey, long text in a narrow viewport" },
  "survey-freeform-dark": { state: "survey, freeform", dark: true },
  "survey-dark": { state: "survey, single-choice", step: "select an option", dark: true },
};

// Playwright installs this font on Linux, others change with the image of the CI runner
const FONT_CSS = `
  :root { --flows-basicsV2-font-family: "Liberation Sans", Arial, sans-serif; }
  body { font-family: "Liberation Sans", Arial, sans-serif; }
`;
const DARK_CSS = "html { background: #111; color: #eee; }";

test.use({ viewport: { width: 800, height: 600 } });

test("every component has a screenshot", () => {
  const states = Object.values(SCREENSHOTS).map(({ state }) => getState(state));
  expect(getComponentNames(states)).toEqual(getComponentNames(COMPONENT_STATES));
});

for (const [name, screenshot] of Object.entries(SCREENSHOTS)) {
  test(`screenshot ${name}`, async ({ page, browserName }) => {
    // Text looks different on every operating system, and the pictures in the repository are from CI
    test.skip(browserName !== "chromium" || process.platform !== "linux", "Only on Linux in CI");

    const { step: lastStep, dark, viewport } = screenshot;
    const state = getState(screenshot.state);
    const steps = state.steps ?? [];
    const lastIndex = lastStep ? steps.findIndex((item) => item.name === lastStep) : steps.length;
    if (lastIndex === -1 && lastStep !== "start")
      throw new Error(`"${state.name}" has no step "${lastStep}"`);

    await openState(page, "react", {
      ...state,
      viewport: viewport ?? state.viewport,
      pageCss: [state.pageCss, FONT_CSS, dark && DARK_CSS].filter(Boolean).join("\n"),
    });
    if (dark)
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
      });
    for (const step of steps.slice(0, lastIndex + 1)) {
      // A click on a moving element scrolls to a different position every time
      await waitForAnimations(page);
      await step.run(page);
    }
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
}
