import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getRenderedParent, isRenderedInside, querySelectorAllDeep } from "./rendered-tree";

describe("rendered tree", () => {
  let host: HTMLElement;
  let dialog: Element;
  let slotted: Element;

  beforeEach(() => {
    document.body.innerHTML = '<div id="host"><p class="item"></p></div>';
    host = document.querySelector("#host")!;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<div class="dialog item"><slot></slot></div><div id="inner"></div>';
    root.querySelector("#inner")!.attachShadow({ mode: "open" }).innerHTML = '<i class="item"></i>';
    dialog = root.querySelector(".dialog")!;
    slotted = host.querySelector("p")!;
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("goes through slots and out of shadow roots", () => {
    const parents = [slotted];
    for (let parent = getRenderedParent(slotted); parent; parent = getRenderedParent(parent))
      parents.push(parent);
    expect(parents.map((element) => element.localName)).toEqual([
      "p",
      "slot",
      "div",
      "div",
      "body",
      "html",
    ]);
  });
  it("finds out whether an element is inside another one", () => {
    expect(isRenderedInside(slotted, dialog)).toBe(true);
    expect(isRenderedInside(dialog, dialog)).toBe(true);
    expect(isRenderedInside(host, dialog)).toBe(false);
  });
  it("finds elements in nested shadow roots", () => {
    expect(querySelectorAllDeep(".item").map((element) => element.localName)).toEqual([
      "p",
      "div",
      "i",
    ]);
  });
});
