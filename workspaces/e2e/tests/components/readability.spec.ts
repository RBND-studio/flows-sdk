import type { Page } from "@playwright/test";
import {
  CARD,
  CHECKLIST,
  COMPONENT_STATES,
  type ComponentState,
  getState,
  HINT,
  MODAL,
  openState,
  SURVEY,
  TOOLTIP,
} from "../component-states";
import { expect, test } from "../fixtures";
import { waitForAnimations } from "../utils";

const COMPONENTS = [CARD, CHECKLIST, HINT, MODAL, SURVEY, TOOLTIP].join(", ");

const openWithSteps = async (
  page: Page,
  packageName: "js" | "react",
  state: ComponentState,
): Promise<void> => {
  await openState(page, packageName, state);
  for (const step of state.steps ?? []) {
    await waitForAnimations(page);
    await step.run(page);
  }
  await waitForAnimations(page);
};

/** Parts that are wider than their component, or a component that is wider than the screen */
const getCutOffParts = (page: Page): Promise<string[]> =>
  page.locator(COMPONENTS).evaluateAll((components) =>
    components.flatMap((component) => {
      const box = component.getBoundingClientRect();
      const isWiderThanScreen = box.left < 0 || box.right > window.innerWidth;
      return [
        ...(isWiderThanScreen
          ? [`${component.getAttribute("class")} is wider than the screen`]
          : []),
        ...Array.from(component.querySelectorAll("*"))
          .filter((part) => {
            const partBox = part.getBoundingClientRect();
            return partBox.left < box.left - 1 || partBox.right > box.right + 1;
          })
          .map((part) => `${part.localName}.${part.getAttribute("class")}`),
      ];
    }),
  );

/** Texts and icons that are hard to tell from their background, with the contrast ratio */
const getLowContrast = (page: Page): Promise<string[]> =>
  page.locator(COMPONENTS).evaluateAll((components) => {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    const getLuminance = (colors: string[]): number => {
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      const [red, green, blue] = Array.from(context.getImageData(0, 0, 1, 1).data, (value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const getBackgrounds = (element: Element | null): string[] =>
      element
        ? [...getBackgrounds(element.parentElement), getComputedStyle(element).backgroundColor]
        : ["white"];

    return components.flatMap((component) =>
      Array.from(component.querySelectorAll("*")).flatMap((part) => {
        const hasText = Array.from(part.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const isField = part instanceof HTMLTextAreaElement;
        const isIcon = part.localName === "svg";
        if (!hasText && !isField && !isIcon) return [];
        const backgrounds = getBackgrounds(part);
        const background = getLuminance(backgrounds);
        const name = part.textContent?.trim() || part.parentElement?.getAttribute("aria-label");
        const colors = { [`${part.localName} "${name}"`]: getComputedStyle(part).color };
        if (isField) colors.placeholder = getComputedStyle(part, "::placeholder").color;
        return Object.entries(colors).flatMap(([label, value]) => {
          const color = getLuminance([...backgrounds, value]);
          const ratio = (Math.max(background, color) + 0.05) / (Math.min(background, color) + 0.05);
          // Limits of WCAG AA for icons and for text
          return ratio >= (isIcon ? 3 : 4.5) ? [] : [`${label}: ${ratio.toFixed(1)}`];
        });
      }),
    );
  });

const LONG_STATES = COMPONENT_STATES.filter(({ name }) => /long text|narrow viewport/.test(name));
const CONTRAST_STATES = [
  "card, two buttons",
  "modal, two buttons",
  "tooltip, two buttons",
  "tour hint",
  "checklist, items",
  "checklist, completed",
  "survey, freeform",
  "survey, single-choice",
  "survey, rating",
];

const RICH_TEXT =
  '<h3>Heading</h3><p>Text with <a href="https://example.com">a link</a></p>' +
  "<ul><li>Item</li></ul><ol><li>Step</li></ol>";
// What Tailwind and similar resets do
const RESET = `
  a { color: inherit; text-decoration: inherit; }
  ul, ol { margin: 0; padding: 0; list-style: none; }
  h3 { font-size: inherit; font-weight: inherit; }
`;

const run = (packageName: "js" | "react") => {
  test(`${packageName} - rich text keeps its look on a page with a CSS reset`, async ({ page }) => {
    const state = getState("modal, no buttons");
    const blocks = state.blocks.map((block) => ({
      ...block,
      data: { ...block.data, body: RICH_TEXT },
    }));
    await openState(page, packageName, { ...state, blocks, pageCss: RESET });
    const modal = page.locator(MODAL);
    await expect(modal.getByRole("link")).toHaveCSS("text-decoration-line", "underline");
    await expect(modal.getByRole("heading")).toHaveCSS("font-weight", "600");
    await expect(modal.locator("ul")).toHaveCSS("list-style-type", "disc");
    await expect(modal.locator("ol")).toHaveCSS("list-style-type", "decimal");
    await expect(modal.locator("ul")).toHaveCSS("text-align", "left");
  });

  test(`${packageName} - links have the text color of a theme below the root`, async ({ page }) => {
    await openState(page, packageName, {
      ...getState("modal, two buttons"),
      pageCss: "body { --flows-basicsV2-fg-default: rgb(1, 2, 3); }",
    });
    const link = page.locator(MODAL).getByRole("link");
    await expect(link).toHaveCSS("color", "rgb(1, 2, 3)");
    await page.evaluate(() => {
      document.body.style.setProperty("--flows-basicsV2-fg-link", "rgb(4, 5, 6)");
    });
    await expect(link).toHaveCSS("color", "rgb(4, 5, 6)");
  });

  for (const state of LONG_STATES) {
    test(`${packageName} - ${state.name} isn't cut off`, async ({ page }) => {
      await openWithSteps(page, packageName, state);
      expect(await getCutOffParts(page)).toEqual([]);
    });
  }

  for (const state of COMPONENT_STATES.filter(({ name }) => CONTRAST_STATES.includes(name))) {
    test(`${packageName} - ${state.name} is readable in light and dark mode`, async ({ page }) => {
      const steps = state.steps?.filter(({ name }) => !/^hover|completed button/.test(name));
      await openWithSteps(page, packageName, { ...state, steps });
      await page.evaluate(() => {
        // Colors have their final value at once, there is no transition to wait for
        const sheet = new CSSStyleSheet();
        sheet.replaceSync("* { transition: none !important; }");
        document.adoptedStyleSheets.push(sheet);
      });
      expect(await getLowContrast(page), "light").toEqual([]);
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
      });
      expect(await getLowContrast(page), "dark").toEqual([]);
    });
  }
};

run("js");
run("react");
