import { afterEach, describe, expect, it, vi } from "vitest";
import type { Block, TourStep, TourStepType } from "../types";
import { catchBlockError, filterVisibleBlocks, getBlockComponent } from "./blocks";
import { log } from "../log";
import { randomUUID } from "crypto";

const getTourStep = ({
  componentLibraryName,
  type,
}: {
  componentLibraryName?: string;
  type: TourStepType;
}): TourStep => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  componentLibraryName,
  data: {},
  slottable: false,
  type,
  componentType: type === "tour-component" ? "Modal" : undefined,
});

const getBlock = ({
  blockStateId,
  componentLibraryName,
  tourBlocks,
}: {
  blockStateId?: string | undefined;
  tourBlocks?: TourStep[];
  componentLibraryName?: string;
}): Block => ({
  id: randomUUID(),
  workflowId: randomUUID(),
  componentLibraryName,
  blockStateId,
  data: {},
  exitNodes: [],
  slottable: false,
  type: tourBlocks ? "tour" : "component",
  componentType: tourBlocks ? undefined : "Modal",
  tourBlocks,
});

const consoleWarnMock = vi.spyOn(console, "warn").mockImplementation(() => {});

afterEach(() => {
  consoleWarnMock.mockClear();
});

describe("filterVisibleBlocks", () => {
  it("should filter out closed blocks", () => {
    const closedBlockStateIds = ["closed-block-1", "closed-block-2"];
    const blocks: Block[] = [
      getBlock({ blockStateId: "closed-block-1" }),
      getBlock({ blockStateId: "open-block" }),
    ];

    const visibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds,
      freeOrg: false,
      hostname: "example.com",
    });
    expect(visibleBlocks).toHaveLength(1);
    expect(visibleBlocks[0]?.blockStateId).toBe("open-block");
  });
  it("should return all blocks if no closed blocks are specified", () => {
    const blocks: Block[] = [
      getBlock({ blockStateId: "block-1" }),
      getBlock({ blockStateId: undefined }),
    ];

    const visibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds: [],
      freeOrg: false,
      hostname: "example.com",
    });
    expect(visibleBlocks).toHaveLength(2);
  });

  it("should keep all components when freeOrg is false or hostname is localhost", () => {
    const blocks: Block[] = [
      getBlock({ blockStateId: "block-1", componentLibraryName: "library-1" }),
      getBlock({ blockStateId: "block-2" }),
      getBlock({
        blockStateId: undefined,
        tourBlocks: [
          getTourStep({ componentLibraryName: "library-2", type: "tour-component" }),
          getTourStep({ type: "tour-component" }),
          getTourStep({ type: "wait" }),
        ],
      }),
    ];

    const visibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds: [],
      freeOrg: false,
      hostname: "example.com",
    });
    expect(visibleBlocks).toHaveLength(3);
    expect(visibleBlocks[2]?.tourBlocks).toHaveLength(3);
    expect(consoleWarnMock).not.toHaveBeenCalled();

    const localhostVisibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds: [],
      freeOrg: true,
      hostname: "localhost",
    });
    expect(consoleWarnMock).not.toHaveBeenCalled();
    expect(localhostVisibleBlocks).toHaveLength(3);
    expect(localhostVisibleBlocks[2]?.tourBlocks).toHaveLength(3);
  });
  it("should filter out custom components when freeOrg is true", () => {
    const blocks: Block[] = [
      getBlock({ blockStateId: "block-1", componentLibraryName: "library-1" }),
      getBlock({ blockStateId: "block-2" }),
      getBlock({
        blockStateId: undefined,
        tourBlocks: [
          getTourStep({ componentLibraryName: "library-2", type: "tour-component" }),
          getTourStep({ type: "tour-component" }),
          getTourStep({ type: "wait" }),
        ],
      }),
    ];
    const visibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds: [],
      freeOrg: true,
      hostname: "example.com",
    });
    expect(consoleWarnMock).toHaveBeenCalledWith(
      expect.stringContaining("Blocked 2 custom components"),
      expect.anything(),
      expect.anything(),
    );
    expect(visibleBlocks).toHaveLength(2);
    expect(visibleBlocks[0]?.blockStateId).toBe("block-1");
    expect(visibleBlocks[1]?.tourBlocks).toHaveLength(2);
    expect(visibleBlocks[1]?.tourBlocks?.[0]?.componentLibraryName).toBe("library-2");
    expect(visibleBlocks[1]?.tourBlocks?.[1]?.type).toBe("wait");
  });
  it("should filter closed blocks and custom components at the same time", () => {
    const blocks: Block[] = [
      getBlock({ blockStateId: "block-1", componentLibraryName: "library-1" }),
      getBlock({ blockStateId: "block-2" }),
      getBlock({ blockStateId: "block-3" }),
      getBlock({
        blockStateId: "tour-block",
        tourBlocks: [getTourStep({ type: "tour-component" })],
      }),
    ];

    const visibleBlocks = filterVisibleBlocks(blocks, {
      closedBlockStateIds: ["block-2"],
      freeOrg: true,
      hostname: "example.com",
    });
    expect(consoleWarnMock).toHaveBeenCalledWith(
      expect.stringContaining("Blocked 3 custom component"),
      expect.anything(),
      expect.anything(),
    );
    expect(visibleBlocks).toHaveLength(2);
    expect(visibleBlocks[0]?.blockStateId).toBe("block-1");
    expect(visibleBlocks[1]?.blockStateId).toBe("tour-block");
  });
});

describe("getBlockComponent", () => {
  const Modal = (): null => null;
  const components: Record<string, () => null> = { Modal };

  it("should return registered components", () => {
    expect(getBlockComponent(components, "Modal")).toBe(Modal);
    expect(getBlockComponent(components, "Card")).toBeUndefined();
  });

  it.each(["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"])(
    "should not return Object.prototype member %j",
    (componentType) => {
      expect(getBlockComponent(components, componentType)).toBeUndefined();
      expect(getBlockComponent(Object.create(components), componentType)).toBeUndefined();
    },
  );

  it("should return components of maps that inherit or resolve them", () => {
    expect(getBlockComponent(Object.create(components) as typeof components, "Modal")).toBe(Modal);
    const lazy = new Proxy({} as typeof components, {
      get: (_, name) => (name === "Modal" ? Modal : undefined),
    });
    expect(getBlockComponent(lazy, "Modal")).toBe(Modal);
    expect(getBlockComponent({ constructor: Modal }, "constructor")).toBe(Modal);
  });
});

describe("catchBlockError", () => {
  it("should return the result, or the fallback and log once when it throws", () => {
    const error = vi.spyOn(log, "error").mockImplementation(() => undefined);
    const fail = (): string => {
      throw new TypeError("Cannot read properties of null");
    };

    expect(catchBlockError("ok", () => "value", "fallback")).toBe("value");
    expect(catchBlockError("broken", fail, "fallback")).toBe("fallback");
    expect(catchBlockError("broken", fail, "fallback")).toBe("fallback");
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]?.[0]).toContain('"broken"');
    error.mockRestore();
  });
});
