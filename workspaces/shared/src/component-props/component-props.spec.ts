import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { log } from "../log";
import type { Block, TourStep } from "../types";
import { createComponentProps } from "./component-props";
import { createTourComponentProps } from "./tour-props";

const getBlock = (block: Partial<Block>): Block => ({
  id: "block-id",
  workflowId: "workflow-id",
  type: "component",
  componentType: "Card",
  data: {},
  exitNodes: [],
  slottable: false,
  ...block,
});

const createProps = (block: Partial<Block>): Record<string, unknown> =>
  createComponentProps({
    block: getBlock(block),
    removeBlock: () => undefined,
    exitNodeCb: () => Promise.resolve(),
    setStateMemory: () => Promise.resolve(),
    userProperties: {},
    freeOrg: false,
  }) as Record<string, unknown>;

describe("createComponentProps", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).polluted;
  });

  it.each(["__proto__.polluted", "constructor.prototype.polluted", "__proto__[polluted]"])(
    "should not pollute Object.prototype through property key %j",
    (key) => {
      createProps({
        propertyMeta: [
          { key, type: "state-memory", value: true },
          { key, type: "action", value: { label: "Open" } },
        ],
      });
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    },
  );

  it("should not pollute Object.prototype through block data", () => {
    const data = JSON.parse(
      '{"__proto__": {"polluted": true}, "items": [{"__proto__": {"polluted": true}}], "f__exit_nodes": ["__proto__"]}',
    ) as Record<string, unknown>;
    createProps({ data, exitNodes: ["__proto__"] });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("createComponentProps __flows", () => {
  it("should not let block data replace __flows", () => {
    const props = createProps({ data: { __flows: null, title: "Title" } });
    expect(props.__flows).toMatchObject({
      id: "block-id",
      workflowId: "workflow-id",
      freeOrg: false,
    });
    expect(props.title).toBe("Title");
  });
});

describe("isExit of an action", () => {
  const getIsExit = (props: object): unknown =>
    (props as { primaryButton: { isExit?: boolean } }).primaryButton.isExit;

  it.each([
    ["an exit node", "close", true],
    ["a block trigger", "other", false],
    ["only a URL", undefined, false],
    ["an empty exit node", "", false],
  ])("should be right for %s in a block", (_, exitNode, expected) => {
    const props = createProps({
      exitNodes: ["close"],
      propertyMeta: [{ key: "primaryButton", type: "action", value: { label: "Open", exitNode } }],
    });
    expect(getIsExit(props)).toBe(expected);
  });
  it.each([
    ["continue", 0, true],
    ["cancel", 0, true],
    ["previous", 0, false],
    ["previous", 1, true],
    ["other", 1, false],
    [undefined, 1, false],
  ])("should be right for %s in tour step %i", (exitNode, currentIndex, expected) => {
    const tourStep: TourStep = {
      id: "step-id",
      workflowId: "workflow-id",
      type: "tour-component",
      data: {},
      slottable: false,
      propertyMeta: [{ key: "primaryButton", type: "action", value: { label: "Open", exitNode } }],
    };
    const props = createTourComponentProps({
      tourSteps: [tourStep, tourStep],
      tourStep,
      currentIndex,
      freeOrg: false,
      userProperties: {},
      handleCancel: () => undefined,
      handleContinue: () => undefined,
      handlePrevious: () => undefined,
    });
    expect(getIsExit(props)).toBe(expected);
  });
});

describe("createComponentProps property keys", () => {
  it.each([
    "items.4294967294",
    "items[4294967294].completed",
    'items["4294967294"]',
    "items['100000']",
    "items.100000",
    // es-toolkit `set` drops the escape and joins the quoted pieces into one index
    "items['42949\\67294']",
    'items["4294"9672"94"]',
  ])("should ignore property key %j with a huge index", (key) => {
    const props = createProps({
      data: { items: [{ title: "Item" }] },
      propertyMeta: [{ key: key as string, type: "state-memory", value: true }],
    });
    expect((props.items as unknown[]).length).toBe(1);
  });

  // `set` would use an array as the path as it is
  it.each([[["items", "4294967294"]], [["items", 4294967294]]])(
    "should ignore the property key %j that isn't a string",
    (key) => {
      const props = createProps({
        data: { items: [{ title: "Item" }] },
        propertyMeta: [{ key: key as unknown as string, type: "state-memory", value: true }],
      });
      expect((props.items as unknown[]).length).toBe(1);
    },
  );

  it("should keep property keys with small indexes", () => {
    const props = createProps({
      data: { items: [{ title: "Item" }] },
      propertyMeta: [
        { key: "items.0.completed", type: "state-memory", value: true },
        { key: "items.10000", type: "state-memory", value: true },
      ],
    });
    const items = props.items as { completed?: { value: boolean } }[];
    expect(items[0]?.completed?.value).toBe(true);
    expect(items).toHaveLength(10_001);
  });

  it("should keep a quoted key that only looks like an index", () => {
    const props = createProps({
      data: { labels: {} },
      propertyMeta: [{ key: 'labels["1.20000"]', type: "state-memory", value: true }],
    });
    expect(props.labels).toHaveProperty(["1.20000"]);
  });
});

describe("createComponentProps property keys that leave the block data", () => {
  const nested = getBlock({ data: { label: "Open", url: "javascript:alert(1)" } });

  beforeEach(() => {
    vi.spyOn(log, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Object.prototype.hasOwnProperty as { call?: unknown }).call;
    delete (Array.prototype.map as { call?: unknown }).call;
  });

  it.each([
    ["hasOwnProperty.call", Reflect.get(Object.prototype, "hasOwnProperty") as object],
    ["items.map.call", Reflect.get(Array.prototype, "map") as object],
  ])("should not change functions of the page through %j", (key, fn) => {
    createProps({
      data: { items: [] },
      propertyMeta: [{ key, type: "action", value: { label: "Open" } }],
    });
    expect(Object.getOwnPropertyNames(fn)).not.toContain("call");
  });

  it.each(["nested.primaryButton", "items.0.primaryButton"])(
    "should not set the named property %j on a list",
    (key) => {
      const props = createProps({
        data: { nested: [], items: [] },
        propertyMeta: [
          { key: "items.0.0", type: "state-memory", value: true },
          { key, type: "block-state", value: nested },
        ],
      });
      const items = props.items as { primaryButton?: unknown }[];
      expect(props.nested).not.toHaveProperty("primaryButton");
      expect(items[0]).not.toHaveProperty("primaryButton");
    },
  );

  it.each(["close.url", "close.primaryButton", "child.setValue.primaryButton"])(
    "should not set %j on a function",
    (key) => {
      const props = createProps({
        data: { f__exit_nodes: ["close"] },
        propertyMeta: [
          { key: "child", type: "state-memory", value: true },
          { key, type: "block-state", value: nested },
        ],
      });
      expect(Object.keys(props.close as object)).toEqual([]);
      expect(Object.keys((props.child as { setValue: object }).setValue)).toEqual([]);
    },
  );

  it("should not let a property key replace __flows of a nested block", () => {
    const props = createProps({
      propertyMeta: [
        { key: "child", type: "block-state", value: getBlock({ id: "child-id" }) },
        { key: "child.__flows", type: "action", value: { label: "Open" } },
      ],
    });
    expect(props.child).toHaveProperty("__flows.id", "child-id");
  });

  it("should still replace an exit node with the action of the same name", () => {
    const props = createProps({
      data: { items: [{ f__exit_nodes: ["complete"] }], f__exit_nodes: ["primaryButton"] },
      propertyMeta: [
        { key: "primaryButton", type: "action", value: { label: "Open" } },
        { key: "items.0.complete", type: "action", value: { label: "Complete" } },
        { key: "items.1.complete", type: "action", value: { label: "Complete" } },
      ],
    });
    expect(props.primaryButton).toMatchObject({ label: "Open" });
    expect(props.items).toMatchObject([
      { complete: { label: "Complete" } },
      { complete: { label: "Complete" } },
    ]);
  });
});

describe("action URLs in block data without propertyMeta", () => {
  const unsafe = { label: "Open", url: "javascript:alert(1)" };
  const safe = { label: "Open", url: "/docs", openInNew: true };

  beforeEach(() => {
    vi.spyOn(log, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains;
  });

  it("should remove unsafe URLs and keep the rest of the action", () => {
    const data = { primaryButton: unsafe, items: [{ title: "Item", secondaryButton: unsafe }] };
    const props = createProps({ data });
    expect(props.primaryButton).toEqual({ label: "Open" });
    expect(props.items).toEqual([{ title: "Item", secondaryButton: { label: "Open" } }]);
    expect(data.primaryButton).toBe(unsafe);
    expect(unsafe.url).toBe("javascript:alert(1)");
  });

  it("should keep safe URLs", () => {
    const props = createProps({ data: { primaryButton: safe, items: [{ primaryButton: safe }] } });
    expect(props.primaryButton).toEqual(safe);
    expect(props.items).toEqual([{ primaryButton: safe }]);
  });

  it("should apply allowedLinkDomains", () => {
    (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains = [
      "customer.com",
    ];
    const props = createProps({
      data: {
        primaryButton: { label: "Open", url: "https://evil.example" },
        secondaryButton: { label: "Open", url: "https://customer.com/docs" },
      },
    });
    expect(props.primaryButton).toEqual({ label: "Open" });
    expect(props.secondaryButton).toHaveProperty("url", "https://customer.com/docs");
  });

  it("should remove URLs that aren't strings", () => {
    const url = { protocol: "javascript:", pathname: "alert(1)" };
    const props = createProps({ data: { primaryButton: { label: "Open", url } } });
    expect(props.primaryButton).toEqual({ label: "Open" });
  });

  it.each([[{ label: "Open", url: "/docs" }], [[]]])(
    "should not let a property key replace the URL of %j",
    (primaryButton) => {
      const block = getBlock({ data: { protocol: "javascript:", pathname: "alert(1)" } });
      const props = createProps({
        data: { primaryButton },
        propertyMeta: [{ key: "primaryButton.url", type: "block-state", value: block }],
      });
      expect((props.primaryButton as { url?: unknown }).url).toBeUndefined();
    },
  );

  it("should check actions that a list item inherits from __proto__", () => {
    const data = JSON.parse(
      '{"items": [{"__proto__": {"primaryButton": {"label": "Open", "url": "javascript:alert(1)"}}}]}',
    ) as Record<string, unknown>;
    const items = createProps({ data }).items as { primaryButton?: { url?: string } }[];
    expect(items[0]?.primaryButton?.url).toBeUndefined();
  });

  it("should check actions of nested blocks", () => {
    const value = getBlock({ data: { title: "Child", primaryButton: unsafe } });
    const props = createProps({ propertyMeta: [{ key: "child", type: "block-state", value }] });
    expect(props.child).toMatchObject({ title: "Child", primaryButton: { label: "Open" } });
    expect((props.child as { primaryButton: object }).primaryButton).toEqual({ label: "Open" });
  });

  it.each(["primaryButton", "items.0.primaryButton"])(
    "should check a nested block at %j, where the component expects an action",
    (key) => {
      const props = createProps({
        data: { items: [{}] },
        propertyMeta: [{ key, type: "block-state", value: getBlock({ data: unsafe }) }],
      });
      const items = props.items as { primaryButton?: { url?: string } }[];
      const action = (props.primaryButton ?? items[0]?.primaryButton) as typeof unsafe;
      expect(action.label).toBe("Open");
      expect(action.url).toBeUndefined();
    },
  );

  it("should keep the data of five blocks nested in list items", () => {
    const triggers = [{ type: "transition" as const }];
    let block = getBlock({
      data: { items: [{ title: "Innermost" }] },
      propertyMeta: [{ key: "items.0.completed", type: "state-memory", value: true, triggers }],
    });
    for (let i = 0; i < 5; i++) {
      block = getBlock({
        data: { items: [{ title: "Item" }] },
        propertyMeta: [{ key: "items.0.child", type: "block-state", value: block }],
      });
    }
    let props = createProps(block) as { items: { child: unknown }[] };
    for (let i = 0; i < 5; i++) props = props.items[0]?.child as typeof props;
    expect(props.items).toMatchObject([
      { title: "Innermost", completed: { value: true, triggers } },
    ]);
  });

  it("should not throw for deeply nested data", () => {
    const depth = 50_000;
    const data = JSON.parse(
      `{"title": "Title", "deep": ${'{"a":'.repeat(depth)}1${"}".repeat(depth)}}`,
    ) as Record<string, unknown>;
    expect(createProps({ data }).title).toBe("Title");
  });

  it("should not take long for many large list indexes", () => {
    const props = createProps({
      propertyMeta: Array.from({ length: 40_000 }, (_, i) => ({
        key: `list${i}.10000`,
        type: "action" as const,
        value: { label: "Open" },
      })),
    });
    expect(props.list0).toHaveLength(10_001);
  });

  it("should not change text properties named url", () => {
    const data = { url: "javascript:alert(1)", items: [{ url: "javascript:alert(1)" }] };
    expect(createProps({ data })).toMatchObject(data);
  });

  it("should check actions of tour steps", () => {
    const tourStep: TourStep = {
      id: "step-id",
      workflowId: "workflow-id",
      type: "tour-component",
      componentType: "Card",
      data: { primaryButton: unsafe, items: [{ secondaryButton: unsafe }], link: safe },
      slottable: false,
    };
    const props = createTourComponentProps({
      tourSteps: [tourStep],
      tourStep,
      currentIndex: 0,
      freeOrg: false,
      userProperties: {},
      handleCancel: () => undefined,
      handleContinue: () => undefined,
      handlePrevious: () => undefined,
    }) as unknown as Record<string, unknown>;
    expect(props.primaryButton).toEqual({ label: "Open" });
    expect(props.items).toEqual([{ secondaryButton: { label: "Open" } }]);
    expect(props.link).toEqual(safe);
  });
});
