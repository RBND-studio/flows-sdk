import { describe, expect, it } from "vitest";
import { parseWebsocketMessage } from "./websocket-message";

const parse = (data: unknown) =>
  parseWebsocketMessage(new MessageEvent("message", { data: JSON.stringify(data) }));

describe("parseWebsocketMessage", () => {
  it("should parse block updates", () => {
    expect(parse({ exitedBlockIds: ["a"], updatedBlocks: [] })).toEqual({
      type: "block-updates",
      exitedBlockIds: ["a"],
      updatedBlocks: [],
    });
  });

  it.each([
    { exitedBlockIds: "a", updatedBlocks: [] },
    { exitedBlockIds: [], updatedBlocks: {} },
    { exitedBlockIds: null, updatedBlocks: null },
    { exitedBlockIds: [] },
    { exitedBlockIds: [], updatedBlocks: [null] },
    { exitedBlockIds: [], updatedBlocks: [{}] },
    { exitedBlockIds: [], updatedBlocks: [{ id: 1 }] },
    { exitedBlockIds: [1], updatedBlocks: [] },
    { exitedBlockIds: [null], updatedBlocks: [] },
    null,
    [],
  ])("should ignore payload %j", (data) => {
    expect(parse(data)).toBeNull();
  });

  it("should ignore messages that aren't JSON", () => {
    expect(parseWebsocketMessage(new MessageEvent("message", { data: "{" }))).toBeNull();
    expect(parseWebsocketMessage(new MessageEvent("message", { data: new Blob() }))).toBeNull();
  });
});
