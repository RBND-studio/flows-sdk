import { describe, expect, it } from "vitest";
import { createSurveyComponentProps, getRatingBounds } from "./survey-props";

describe("getRatingBounds", () => {
  it("should keep the bounds from Flows", () => {
    expect(getRatingBounds(0, 10)).toEqual({ minValue: 0, maxValue: 10 });
    expect(getRatingBounds(1, 5)).toEqual({ minValue: 1, maxValue: 5 });
  });

  it("should default to 1 to 5", () => {
    expect(getRatingBounds(undefined, undefined)).toEqual({ minValue: 1, maxValue: 5 });
    expect(getRatingBounds("1", 1.5)).toEqual({ minValue: 1, maxValue: 5 });
  });

  it("should default each missing bound", () => {
    expect(getRatingBounds(0, undefined)).toEqual({ minValue: 0, maxValue: 5 });
    expect(getRatingBounds(undefined, 10)).toEqual({ minValue: 1, maxValue: 10 });
  });

  it("should default both bounds when one is invalid or they're reversed", () => {
    for (const [min, max] of [
      [6, 1.5],
      [6, "10"],
      [6, undefined],
      [10, 1],
    ]) {
      expect(getRatingBounds(min, max)).toEqual({ minValue: 1, maxValue: 5 });
    }
  });

  it("should limit the number of options", () => {
    expect(getRatingBounds(1, 1_000_000_000)).toEqual({ minValue: 1, maxValue: 100 });
    expect(getRatingBounds(0, Number.MAX_SAFE_INTEGER)).toEqual({ minValue: 0, maxValue: 99 });
  });
});

describe("createSurveyComponentProps", () => {
  // Custom survey components use the URL from their props as it is
  it.each(["link", "end-screen"] as const)("should check the url of a %s question", (type) => {
    const getQuestion = (url: string): unknown => {
      const props = createSurveyComponentProps({
        block: {
          id: "block-id",
          workflowId: "workflow-id",
          type: "survey",
          componentType: "Survey",
          data: {},
          exitNodes: [],
          slottable: false,
          survey: {
            id: "survey-id",
            questions: [
              { id: "question-id", type, title: "Title", description: "", optional: false, url },
            ],
          },
        },
        removeBlock: () => undefined,
        exitNodeCb: () => Promise.resolve(),
        setStateMemory: () => Promise.resolve(),
        submitSurvey: () => Promise.resolve(),
        userProperties: { scheme: "javascript" },
        freeOrg: false,
      });
      return props?.survey.questions.at(0);
    };

    expect(getQuestion("https://example.com/docs")).toMatchObject({
      url: "https://example.com/docs",
    });
    expect(getQuestion("javascript:alert(1)")).toMatchObject({ url: "" });
    expect(getQuestion("{{ scheme }}:alert(1)")).toMatchObject({ url: "" });
  });
});
