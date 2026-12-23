import { afterEach, describe, expect, it, vi } from "vitest";
import { log } from "../log";
import * as matchers from "./matchers";

describe("pathnameMatch", () => {
  it("should return true if operator is undefined", () => {
    expect(matchers.pathnameMatch({ pathname: "pathname", value: ["pathname"] })).toBe(true);
  });
  it("should return true if value is undefined", () => {
    expect(matchers.pathnameMatch({ operator: "contains", pathname: "pathname" })).toBe(true);
  });
  it("should return true if value is undefined", () => {
    expect(matchers.pathnameMatch({ operator: "contains", pathname: "pathname" })).toBe(true);
  });
  it("should return false if operator doesn't match", () => {
    expect(
      matchers.pathnameMatch({ operator: "contains", pathname: "wrong", value: ["pathname"] }),
    ).toBe(false);
  });
  it("should return true if operator matchers", () => {
    expect(
      matchers.pathnameMatch({ operator: "contains", pathname: "pathname", value: ["pathname"] }),
    ).toBe(true);
  });
});

describe("elementContains", () => {
  it("should return true if element contains value", () => {
    const parent = document.createElement("div");
    parent.classList.add("parent");
    const child = document.createElement("div");
    child.classList.add("child");
    parent.appendChild(child);
    document.body.appendChild(parent);
    expect(matchers.elementContains({ eventTarget: child, value: ".parent" })).toBe(true);
  });
  it("should return true if element is equal to value", () => {
    const parent = document.createElement("div");
    parent.classList.add("parent");
    document.body.appendChild(parent);
    expect(matchers.elementContains({ eventTarget: parent, value: ".parent" })).toBe(true);
  });
  it("should return true if two elements are found and only the second one contains the eventTarget", () => {
    const parent1 = document.createElement("div");
    parent1.classList.add("parent");
    const parent2 = document.createElement("div");
    parent2.classList.add("parent");
    const child = document.createElement("div");
    child.classList.add("child");
    parent2.appendChild(child);
    document.body.appendChild(parent1);
    document.body.appendChild(parent2);
    expect(matchers.elementContains({ eventTarget: child, value: ".parent" })).toBe(true);
  });
  it("should return false if element doesn't contain value", () => {
    const parent = document.createElement("div");
    parent.classList.add("parent");
    const child = document.createElement("div");
    child.classList.add("child");
    document.body.appendChild(parent);
    document.body.appendChild(child);
    expect(matchers.elementContains({ eventTarget: parent, value: ".child" })).toBe(false);
  });
  it("should return false if value is undefined", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    expect(matchers.elementContains({ eventTarget: el, value: undefined })).toBe(false);
  });
});

describe("elementExists", () => {
  it("should return false if selector is not a string", () => {
    expect(matchers.elementExists(123)).toBe(false);
    expect(matchers.elementExists(null)).toBe(false);
    expect(matchers.elementExists(undefined)).toBe(false);
    expect(matchers.elementExists({})).toBe(false);
    expect(matchers.elementExists(false)).toBe(false);
  });
  it("should return true if selector is an empty string", () => {
    expect(matchers.elementExists("")).toBe(true);
    expect(matchers.elementExists(" ")).toBe(true);
    expect(matchers.elementExists("   ")).toBe(true);
  });
  it("should return false if element doesn't exist", () => {
    expect(matchers.elementExists(".non-existent")).toBe(false);
  });
  it("should return true if element exists", () => {
    const el = document.createElement("div");
    el.classList.add("existent");
    document.body.appendChild(el);
    expect(matchers.elementExists(".existent")).toBe(true);
  });
});

describe("elementNotExists", () => {
  it("should return false if selector is not a string", () => {
    expect(matchers.elementNotExists(123)).toBe(false);
    expect(matchers.elementNotExists(null)).toBe(false);
    expect(matchers.elementNotExists(undefined)).toBe(false);
    expect(matchers.elementNotExists({})).toBe(false);
    expect(matchers.elementNotExists(false)).toBe(false);
  });
  it("should return true if selector is an empty string", () => {
    expect(matchers.elementNotExists("")).toBe(true);
    expect(matchers.elementNotExists(" ")).toBe(true);
    expect(matchers.elementNotExists("   ")).toBe(true);
  });
  it("should return true if element doesn't exist", () => {
    expect(matchers.elementNotExists(".non-existent")).toBe(true);
  });
  it("should return false if element exists", () => {
    const el = document.createElement("div");
    el.classList.add("existent");
    document.body.appendChild(el);
    expect(matchers.elementNotExists(".existent")).toBe(false);
  });
});

describe("invalid selectors", () => {
  const INVALID_SELECTORS = ["<invalid>", "h1:unknown-pseudo", "a[]", "div,", "]"];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(INVALID_SELECTORS)("should treat %j as invalid without throwing", (selector) => {
    vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const el = document.createElement("div");
    document.body.appendChild(el);

    expect(matchers.isValidSelector(selector)).toBe(false);
    expect(matchers.querySelectorSafe(selector)).toBeNull();
    expect(matchers.elementExists(selector)).toBe(false);
    // An invalid selector doesn't match either condition
    expect(matchers.elementNotExists(selector)).toBe(false);
    expect(matchers.elementContains({ eventTarget: el, value: selector })).toBe(false);
  });

  it("should warn once per invalid selector", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    matchers.isValidSelector("<warn-once>");
    matchers.isValidSelector("<warn-once>");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[1]).toBe("<warn-once>");
  });

  it("should query valid selectors", () => {
    const el = document.createElement("section");
    el.classList.add("valid-selector");
    document.body.appendChild(el);
    expect(matchers.isValidSelector(".valid-selector")).toBe(true);
    expect(matchers.querySelectorSafe(".valid-selector")).toBe(el);
  });
});
