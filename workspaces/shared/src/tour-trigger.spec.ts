import { afterEach, describe, expect, it, vi } from "vitest";
import { log } from "./log";
import { blockTriggerMatch } from "./tour-trigger";
import type { TourTriggerExpression } from "./types";

const match = (expression: TourTriggerExpression, event?: Event): boolean =>
  blockTriggerMatch({ $and: [expression] }, { pathname: "/", userProperties: {}, event });

describe("blockTriggerMatch with invalid selectors", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["dom-element", "not-dom-element", "click"] as const)(
    "should not match an invalid %s selector",
    (type) => {
      vi.spyOn(log, "warn").mockImplementation(() => undefined);
      const event = new MouseEvent("click");
      document.body.dispatchEvent(event);
      Object.defineProperty(event, "target", { value: document.body });

      expect(() => match({ type, value: "<invalid>" }, event)).not.toThrow();
      expect(match({ type, value: "<invalid>" }, event)).toBe(false);
    },
  );

  it("should not match a selector that user properties made invalid", () => {
    vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(
      blockTriggerMatch(
        { $and: [{ type: "dom-element", value: "[data-user='{{ name }}']" }] },
        { pathname: "/", userProperties: { name: "']" } },
      ),
    ).toBe(false);
  });

  it.each(["dom-element", "not-dom-element"] as const)(
    "should not match a %s selector that interpolates to nothing, without a warning",
    (type) => {
      const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
      expect(
        blockTriggerMatch(
          { $and: [{ type, value: "{{ missing }}" }] },
          { pathname: "/", userProperties: {} },
        ),
      ).toBe(false);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it("should not match an invalid navigation regex", () => {
    vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(match({ type: "navigation", operator: "regex", values: ["("] })).toBe(false);
  });
});
