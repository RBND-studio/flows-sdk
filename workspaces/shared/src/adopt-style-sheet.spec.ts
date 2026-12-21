import { afterEach, describe, expect, it } from "vitest";
import { adoptStyleSheet } from "./adopt-style-sheet";

const css = ".flows-test { color: rgb(1, 2, 3); }";

const createPanel = (): HTMLElement => document.body.appendChild(document.createElement("div"));

afterEach(() => {
  document.adoptedStyleSheets = [];
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("adoptStyleSheet", () => {
  it("adds a constructed stylesheet next to the page's own and removes only it", () => {
    const pageSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [pageSheet];

    const remove = adoptStyleSheet(css, createPanel());

    expect(document.adoptedStyleSheets).toHaveLength(2);
    expect(document.adoptedStyleSheets[0]).toBe(pageSheet);
    const sheet = document.adoptedStyleSheets[1];
    expect(sheet?.cssRules[0]?.cssText).toBe(css);
    expect(document.querySelector("style")).toBeNull();

    const laterSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, laterSheet];
    remove();
    expect(document.adoptedStyleSheets).toEqual([pageSheet, laterSheet]);
  });

  it("adds the stylesheet to the shadow root the element is in", () => {
    const shadowRoot = createPanel().attachShadow({ mode: "open" });
    const panel = shadowRoot.appendChild(document.createElement("div"));

    const remove = adoptStyleSheet(css, panel);

    expect(document.adoptedStyleSheets).toHaveLength(0);
    expect(shadowRoot.adoptedStyleSheets[0]?.cssRules[0]?.cssText).toBe(css);
    remove();
    expect(shadowRoot.adoptedStyleSheets).toHaveLength(0);
  });

  it("falls back to a style element without constructed stylesheets", () => {
    const descriptor = Object.getOwnPropertyDescriptor(CSSStyleSheet.prototype, "replaceSync")!;
    Reflect.deleteProperty(CSSStyleSheet.prototype, "replaceSync");
    try {
      const remove = adoptStyleSheet(css, createPanel());
      const shadowRoot = createPanel().attachShadow({ mode: "open" });
      const removeFromShadowRoot = adoptStyleSheet(
        css,
        shadowRoot.appendChild(document.createElement("div")),
      );

      expect(document.adoptedStyleSheets).toHaveLength(0);
      expect(document.head.querySelector("style")?.textContent).toBe(css);
      expect(shadowRoot.querySelector("style")?.textContent).toBe(css);
      remove();
      removeFromShadowRoot();
      expect(document.head.querySelector("style")).toBeNull();
      expect(shadowRoot.querySelector("style")).toBeNull();
    } finally {
      Object.defineProperty(CSSStyleSheet.prototype, "replaceSync", descriptor);
    }
  });
});
