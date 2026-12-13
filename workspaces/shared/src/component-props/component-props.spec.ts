import { afterEach, describe, expect, it } from "vitest";
import type { Block } from "../types";
import { createComponentProps } from "./component-props";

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
