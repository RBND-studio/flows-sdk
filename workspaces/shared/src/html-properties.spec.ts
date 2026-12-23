import { describe, expect, it } from "vitest";
import { createComponentProps } from "./component-props/component-props";
import { createSurveyComponentProps } from "./component-props/survey-props";
import { createTourComponentProps } from "./component-props/tour-props";
import { isHtmlProperty } from "./html-properties";
import type { Block, TourStep } from "./types";

const company = `<a href="https://evil.example/verify">Verify</a> <img src="https://evil.example/t.png">`;
const escaped = `&lt;a href=&quot;https://evil.example/verify&quot;&gt;Verify&lt;/a&gt; &lt;img src=&quot;https://evil.example/t.png&quot;&gt;`;
const userProperties = { company };
const noop = (): Promise<void> => Promise.resolve();

const getBlock = (block: Partial<Block>): Block => ({
  id: "block",
  workflowId: "workflow",
  type: "component",
  data: {},
  exitNodes: [],
  slottable: false,
  ...block,
});

const createProps = (block: Partial<Block>): Record<string, unknown> =>
  createComponentProps({
    block: getBlock(block),
    removeBlock: () => {},
    exitNodeCb: noop,
    setStateMemory: noop,
    userProperties,
    freeOrg: false,
  }) as unknown as Record<string, unknown>;

describe("isHtmlProperty", () => {
  it("should match the html properties of built-in components", () => {
    expect(isHtmlProperty("BasicsV2Modal", "body")).toBe(true);
    expect(isHtmlProperty("BasicsV2FloatingChecklist", "items.title")).toBe(true);
    expect(isHtmlProperty("BasicsV2Modal", "title")).toBe(false);
    expect(isHtmlProperty("MyModal", "body")).toBe(false);
    expect(isHtmlProperty(undefined, "body")).toBe(false);
  });

  it("should not read properties of the object prototype", () => {
    expect(isHtmlProperty("constructor", "body")).toBe(false);
    expect(isHtmlProperty("__proto__", "body")).toBe(false);
    expect(isHtmlProperty("BasicsV2Modal", "length")).toBe(false);
  });
});

describe("personalization in html properties", () => {
  it("should escape property values in html properties and keep them in text properties", () => {
    const props = createProps({
      componentType: "BasicsV2Modal",
      data: { title: "Hi {{company}}", body: "<p>Hello, welcome to {{company}}!</p>" },
    });
    expect(props.title).toBe(`Hi ${company}`);
    expect(props.body).toBe(`<p>Hello, welcome to ${escaped}!</p>`);
  });

  it("should escape property values in floating checklist html properties", () => {
    const props = createProps({
      componentType: "BasicsV2FloatingChecklist",
      data: {
        widgetTitle: "{{company}}",
        popupTitle: "{{company}}",
        popupDescription: "{{company}}",
        items: [{ title: "{{company}}", description: "{{company}}" }],
      },
    });
    expect(props.widgetTitle).toBe(company);
    expect(props.popupTitle).toBe(escaped);
    expect(props.popupDescription).toBe(escaped);
    expect(props.items).toEqual([{ title: escaped, description: escaped }]);
  });

  it("should insert property values as they are in custom components", () => {
    const props = createProps({ componentType: "MyModal", data: { body: "{{company}}" } });
    expect(props.body).toBe(company);
  });

  it("should escape property values in nested block-state blocks", () => {
    const props = createProps({
      componentType: "MyComponent",
      propertyMeta: [
        {
          key: "modal",
          type: "block-state",
          value: getBlock({ componentType: "BasicsV2Modal", data: { body: "{{company}}" } }),
        },
      ],
    });
    expect((props.modal as Record<string, unknown>).body).toBe(escaped);
  });

  it("should escape property values in tour step html properties", () => {
    const tourStep: TourStep = {
      id: "step",
      workflowId: "workflow",
      type: "tour-component",
      componentType: "BasicsV2Tooltip",
      data: { title: "{{company}}", body: "{{company}}" },
      slottable: false,
    };
    const props = createTourComponentProps({
      tourSteps: [tourStep],
      tourStep,
      currentIndex: 0,
      freeOrg: false,
      userProperties,
      handleContinue: () => {},
      handlePrevious: () => {},
      handleCancel: () => {},
    }) as unknown as Record<string, unknown>;
    expect(props.title).toBe(company);
    expect(props.body).toBe(escaped);
  });

  it("should escape property values in survey question titles and descriptions", () => {
    const createSurvey = (componentType: string) =>
      createSurveyComponentProps({
        block: getBlock({
          type: "survey",
          componentType,
          survey: {
            id: "survey",
            questions: [
              {
                id: "question",
                type: "freeform",
                title: "{{company}}",
                description: "{{company}}",
                textPlaceholder: "{{company}}",
                optional: false,
              },
            ],
          },
        }),
        removeBlock: () => {},
        exitNodeCb: noop,
        setStateMemory: noop,
        userProperties,
        freeOrg: false,
        submitSurvey: noop,
      });

    const question = createSurvey("BasicsV2SurveyPopover")?.survey.questions[0];
    expect(question).toMatchObject({
      title: escaped,
      description: escaped,
      placeholder: company,
    });
    expect(createSurvey("MySurvey")?.survey.questions[0]).toMatchObject({
      title: company,
      description: company,
    });
  });
});
