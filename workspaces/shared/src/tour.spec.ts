import { describe, expect, it } from "vitest";
import { getPreviousTourStepIndex } from "./tour";
import type { Block, TourStep } from "./types";

const component: TourStep = {
  id: "component",
  workflowId: "workflow",
  type: "tour-component",
  componentType: "BasicsV2Modal",
  data: {},
  slottable: false,
};
const wait: TourStep = {
  id: "wait",
  workflowId: "workflow",
  type: "wait",
  data: {},
  slottable: false,
};

const getTour = (tourBlocks: TourStep[]): Block => ({
  id: "tour",
  workflowId: "workflow",
  type: "tour",
  data: {},
  exitNodes: [],
  slottable: false,
  tourBlocks,
});

describe("getPreviousTourStepIndex", () => {
  it("should return the step before the current one", () => {
    expect(getPreviousTourStepIndex(getTour([component, component, component]), 2)).toBe(1);
  });
  it("should skip a wait step", () => {
    expect(getPreviousTourStepIndex(getTour([component, wait, component]), 2)).toBe(0);
  });
  it("should skip several wait steps in a row and stop at the closest component", () => {
    const tour = getTour([component, component, wait, wait, component]);
    expect(getPreviousTourStepIndex(tour, 4)).toBe(1);
  });
  it("should return the first step when only wait steps come before the current one", () => {
    expect(getPreviousTourStepIndex(getTour([wait, wait, component]), 2)).toBe(0);
  });
  it("should stay on the first step", () => {
    expect(getPreviousTourStepIndex(getTour([component, component]), 0)).toBe(0);
  });
});
