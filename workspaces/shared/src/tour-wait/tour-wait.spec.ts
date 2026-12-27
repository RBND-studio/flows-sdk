import { expect, it } from "vitest";
import type { TourWait, UserProperties } from "../types";
import { processTourWait } from "./tour-wait";

const tourWait: TourWait = {
  interaction: "navigation",
  element: ".btn-{{name}}",
  page: {
    value: ["{{name1}}", "{{name2}}"],
    operator: "or",
  },
  ms: 100,
};
const userProperties: UserProperties = {
  name: "John",
  name1: "Page1",
  name2: "Page2",
};

it("should return undefined if tourWait is undefined or null", () => {
  expect(processTourWait(undefined, {})).toBeUndefined();
  expect(processTourWait(null, {})).toBeUndefined();
});
it("should return undefined for null fields", () => {
  const fields = processTourWait({ interaction: "delay", element: null, page: null, ms: null }, {});
  expect(fields).toStrictEqual({
    interaction: "delay",
    element: undefined,
    page: undefined,
    ms: undefined,
  });
});
it("should replace with empty string without user properties", () => {
  expect(processTourWait(tourWait, {})).toEqual({
    interaction: "navigation",
    element: ".btn-",
    page: {
      value: ["", ""],
      operator: "or",
    },
    ms: 100,
  });
});
it("should process templates in tourWait", () => {
  expect(processTourWait(tourWait, userProperties)).toEqual({
    interaction: "navigation",
    element: ".btn-John",
    page: {
      value: ["Page1", "Page2"],
      operator: "or",
    },
    ms: 100,
  });
});
