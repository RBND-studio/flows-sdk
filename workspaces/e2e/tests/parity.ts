import type { BrowserContext, Page, Request, TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { openState, type ComponentState, type Step } from "./component-states";
import { expect } from "./fixtures";
import { KNOWN_DIFFERENCES, type KnownDifference } from "./known-sdk-differences";

export interface SdkPages {
  js: Page;
  react: Page;
}

interface CapturedElement {
  parent: string;
  text: string;
  attributes: Record<string, string>;
  box: { x: number; y: number; width: number; height: number };
}

interface Capture {
  elements: Record<string, CapturedElement>;
  order: string[];
  focus: string;
  scroll: string;
  accessibilityTree: string;
  events: string[];
}

interface Difference {
  id: string;
  js: string;
  react: string;
}

// Sent at a moment that depends on timers and rendering, not on what the user did
const BACKGROUND_EVENTS = ["block-activated", "tour-session-heartbeat", "tour-session-hint"];

// Classes are part of the name of each element. The picture and the boxes show what the inline styles
// do, `current value` is what a field shows, and `xmlns` has no effect in HTML.
const IGNORED_ATTRIBUTES = ["class", "style", "value", "xmlns"];

const sentEvents = new WeakMap<Page, string[]>();
const recordEvents = (page: Page): void => {
  const events: string[] = [];
  sentEvents.set(page, events);
  page.on("request", (request: Request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "POST" || !/^\/v2\/sdk\/(events|survey)$/.test(path)) return;
    const body = request.postDataJSON() as Record<string, unknown>;
    if (BACKGROUND_EVENTS.includes(String(body.name))) return;
    const { url: _url, ...rest } = body;
    events.push(JSON.stringify(rest));
  });
};

/** Opens the state in both SDKs, each in its own page of the same browser. */
export const openInBothSdks = async (
  context: BrowserContext,
  page: Page,
  state: ComponentState,
): Promise<SdkPages> => {
  const pages = { js: page, react: await context.newPage() };
  recordEvents(pages.js);
  recordEvents(pages.react);
  // The pages share the origin, and an SDK also sends the events that wait in localStorage
  await pages.react.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { value: sessionStorage });
  });
  await Promise.all([openState(pages.js, "js", state), openState(pages.react, "react", state)]);
  return pages;
};

const capturePage = async (page: Page): Promise<Capture> => {
  const captured = await page.evaluate((ignoredAttributes) => {
    const running = document
      .getAnimations()
      .filter(({ playState }) => playState !== "finished" && playState !== "paused");
    const waitingEvents = JSON.parse(
      localStorage.getItem("flows-events-queue") ?? "[]",
    ) as unknown[];
    if (running.length || waitingEvents.length) return undefined;

    const elements: Record<string, CapturedElement> = {};
    const order: string[] = [];
    const keys = new Map<Element, string>();
    const counts = new Map<string, number>();
    const visit = (element: Element, parent: string, origin: { x: number; y: number }): void => {
      // The custom elements of the JavaScript SDK only wrap what the components render
      if (element.localName.startsWith("flows-")) {
        for (const child of element.children) visit(child, parent, origin);
        return;
      }
      const label = [element.localName, ...element.classList].join(".");
      const count = (counts.get(label) ?? 0) + 1;
      counts.set(label, count);
      const key = count > 1 ? `${label} (${count})` : label;
      const box = element.getBoundingClientRect();
      keys.set(element, key);
      order.push(key);
      const attributes = Object.fromEntries(
        Array.from(element.attributes)
          .filter(({ name }) => !ignoredAttributes.includes(name))
          .map(({ name, value }) => [name, value]),
      );
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
        attributes["current value"] = element.value;
      elements[key] = {
        parent,
        text: Array.from(element.childNodes)
          .map((node) => (node.nodeType === Node.TEXT_NODE ? node.textContent : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim(),
        attributes,
        box: { x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height },
      };
      for (const child of element.children) visit(child, key, box);
    };
    const roots = document.querySelectorAll(
      // The headings are the target elements of tooltips and hints
      'h1, h2, #target, [class*="flows_basicsV2_"]:not([class*="flows_basicsV2_"] *)',
    );
    for (const root of roots) visit(root, "page", { x: 0, y: 0 });

    const focused = document.activeElement;
    return {
      elements,
      order,
      focus: focused ? (keys.get(focused) ?? focused.localName) : "nothing",
      scroll: `${Math.round(window.scrollX)}, ${Math.round(window.scrollY)}`,
    };
  }, IGNORED_ATTRIBUTES);
  if (!captured) throw new Error("An animation is still running or an event is waiting to be sent");
  return {
    ...captured,
    accessibilityTree: await page.locator("body").ariaSnapshot(),
    events: [...sentEvents.get(page)!].sort(),
  };
};

const formatBox = ({ x, y, width, height }: CapturedElement["box"]): string =>
  `x ${x.toFixed(1)}, y ${y.toFixed(1)}, ${width.toFixed(1)} × ${height.toFixed(1)}`;

const compareCaptures = (js: Capture, react: Capture): Difference[] => {
  const differences: Difference[] = [];
  const compare = (id: string, jsValue = "missing", reactValue = "missing"): void => {
    if (jsValue !== reactValue) differences.push({ id, js: jsValue, react: reactValue });
  };
  for (const key of new Set([...js.order, ...react.order])) {
    const jsElement = js.elements[key];
    const reactElement = react.elements[key];
    if (!jsElement || !reactElement) {
      compare(key, jsElement && "rendered", reactElement && "rendered");
      continue;
    }
    compare(`${key} parent`, jsElement.parent, reactElement.parent);
    compare(`${key} text`, jsElement.text, reactElement.text);
    const names = Object.keys({ ...jsElement.attributes, ...reactElement.attributes });
    for (const name of names)
      compare(`${key} [${name}]`, jsElement.attributes[name], reactElement.attributes[name]);
    const sides = ["x", "y", "width", "height"] as const;
    if (sides.some((side) => Math.abs(jsElement.box[side] - reactElement.box[side]) >= 0.5))
      compare(`${key} box`, formatBox(jsElement.box), formatBox(reactElement.box));
  }
  if (!differences.length)
    compare("order of elements", js.order.join("\n"), react.order.join("\n"));
  compare("focus", js.focus, react.focus);
  compare("scroll position", js.scroll, react.scroll);
  compare("accessibility tree", js.accessibilityTree, react.accessibilityTree);
  compare("sent events", js.events.join("\n"), react.events.join("\n"));
  return differences;
};

/** Differences of the two pages except for the picture. Waits for animations to finish. */
const getDifferences = async ({ js, react }: SdkPages): Promise<Difference[]> =>
  compareCaptures(...(await Promise.all([capturePage(js), capturePage(react)])));

const takePicture = (page: Page): Promise<Buffer> => page.screenshot({ caret: "hide" });

// Edges of rounded and rotated shapes depend on which parts of the page the browser repainted. After
// an animation, a few of their pixels differ although the page is the same.
const INVISIBLE_DIFFERENCE = { channel: 4, pixels: 10 };

/** Compares two pictures in the browser, which can decode them without a dependency. */
const diffPictures = (page: Page, js: Buffer, react: Buffer) =>
  page.evaluate(
    async ({ sources, tolerance }) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const bytes = Uint8Array.from(atob(source), (char) => char.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const canvasContext = canvas.getContext("2d")!;
          canvasContext.drawImage(bitmap, 0, 0);
          return {
            canvas,
            canvasContext,
            image: canvasContext.getImageData(0, 0, bitmap.width, bitmap.height),
          };
        }),
      );
      const { canvas, canvasContext, image } = a!;
      let count = 0;
      for (let index = 0; index < image.data.length; index += 4) {
        const isDifferent = [0, 1, 2].some(
          (channel) =>
            Math.abs(image.data[index + channel]! - b!.image.data[index + channel]!) > tolerance,
        );
        if (isDifferent) count += 1;
        image.data.set(isDifferent ? [255, 0, 0, 255] : [0, 0, 0, 24], index);
      }
      canvasContext.putImageData(image, 0, 0);
      return { count, picture: canvas.toDataURL("image/png").split(",")[1]! };
    },
    {
      sources: [js.toString("base64"), react.toString("base64")],
      tolerance: INVISIBLE_DIFFERENCE.channel,
    },
  );

interface PictureDifference {
  pixels: number;
  js: Buffer;
  react: Buffer;
  diff: Buffer;
}

const comparePictures = async ({ js, react }: SdkPages): Promise<PictureDifference | undefined> => {
  const [jsPicture, reactPicture] = await Promise.all([takePicture(js), takePicture(react)]);
  if (jsPicture.equals(reactPicture)) return undefined;
  const { count, picture } = await diffPictures(js, jsPicture, reactPicture);
  if (count <= INVISIBLE_DIFFERENCE.pixels) return undefined;
  return {
    pixels: count,
    js: jsPicture,
    react: reactPicture,
    diff: Buffer.from(picture, "base64"),
  };
};

const formatDifferences = (differences: Difference[]): string =>
  differences.map(({ id, js, react }) => `${id}\n  js:    ${js}\n  react: ${react}`).join("\n");

const align = async (pages: SdkPages, state: ComponentState, skipped?: KnownDifference) => {
  for (const known of KNOWN_DIFFERENCES) {
    const isInScope =
      known.when === "always" || (known.when === "in the state" && known.state === state.name);
    if (isInScope && known !== skipped) await known.align(pages);
  }
};

/**
 * Fails unless both SDKs render the same: elements, classes, attributes, texts, sizes, positions,
 * focus, scroll position, accessibility tree, sent events and the picture. Retries, because the SDKs
 * don't finish rendering at the same time.
 */
export const expectSameInBothSdks = async (
  pages: SdkPages,
  state: ComponentState,
  testInfo: TestInfo,
): Promise<void> => {
  let pictures: PictureDifference | undefined;
  await expect(async () => {
    pictures = undefined;
    await align(pages, state);
    const differences = await getDifferences(pages);
    if (differences.length)
      throw new Error(
        `The SDKs render "${state.name}" differently:\n${formatDifferences(differences)}`,
      );
    pictures = await comparePictures(pages);
    if (pictures)
      throw new Error(`The pictures of "${state.name}" differ in ${pictures.pixels} pixels`);
  })
    .toPass({ timeout: 10_000 })
    .catch(async (error: unknown) => {
      // The HTML report shows attachments with these names as one comparison with a slider
      for (const [suffix, picture] of [
        ["expected", pictures?.js],
        ["actual", pictures?.react],
        ["diff", pictures?.diff],
      ] as const) {
        if (!picture) continue;
        const name = `js-react-${suffix}.png`;
        const path = testInfo.outputPath(name);
        await writeFile(path, picture);
        await testInfo.attach(name, { path, contentType: "image/png" });
      }
      throw error;
    });
};

/** Runs a step in both SDKs, and what brings them back in line if the step has a known difference. */
export const runStep = async (
  pages: SdkPages,
  state: ComponentState,
  step: Step,
  skipped?: KnownDifference,
): Promise<void> => {
  await Promise.all([step.run(pages.js), step.run(pages.react)]);
  for (const known of KNOWN_DIFFERENCES)
    if (known.state === state.name && known.when === `after "${step.name}"` && known !== skipped)
      await known.align(pages);
};

/** Fails when the pages are the same without aligning this difference, so the list can't go stale. */
export const expectKnownDifference = async (
  pages: SdkPages,
  state: ComponentState,
  known: KnownDifference,
): Promise<void> => {
  let previous: string | undefined;
  await expect(async () => {
    await align(pages, state, known);
    const current = formatDifferences(await getDifferences(pages));
    const isSettled = current === previous;
    previous = current;
    expect(isSettled, "The pages are still changing").toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(
    previous,
    `The SDKs are now the same, remove "${known.reason}" from KNOWN_DIFFERENCES`,
  ).not.toBe("");
};
