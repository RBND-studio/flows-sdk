import { describe, expect, it } from "vitest";
import { getModalPosition, getModalSize } from "./modal";

describe("getModalPosition", () => {
  it.each(["center", "top", "bottom-right", "left"])("should keep %j", (position) => {
    expect(getModalPosition(position)).toBe(position);
  });

  it.each([undefined, "", "center fixed inset-0", "unknown", 1, {}])(
    "should use center for %j",
    (position) => {
      expect(getModalPosition(position)).toBe("center");
    },
  );
});

describe("getModalSize", () => {
  it.each(["small", "medium", "auto"])("should keep %j", (size) => {
    expect(getModalSize(size)).toBe(size);
  });

  it.each([undefined, "", "auto w-screen h-screen", "large", null])(
    "should use small for %j",
    (size) => {
      expect(getModalSize(size)).toBe("small");
    },
  );
});
