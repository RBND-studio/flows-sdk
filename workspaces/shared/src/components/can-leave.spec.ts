import { describe, expect, it } from "vitest";
import type { Action } from "../types";
import { canLeave } from "./can-leave";

describe("canLeave", () => {
  const callAction = (): Promise<void> => Promise.resolve();

  it.each<[string, unknown, (Action | undefined)[], boolean | undefined, boolean]>([
    ["nothing", undefined, [undefined, undefined], undefined, false],
    ["a close button", callAction, [], undefined, true],
    ["a string in place of close", "alert(1)", [], undefined, false],
    ["a link", undefined, [{ label: "", url: "/", isExit: false }], undefined, false],
    ["a button that exits", undefined, [{ label: "", callAction, isExit: true }], undefined, true],
    ["a block trigger", undefined, [{ label: "", callAction, isExit: false }], undefined, false],
    ["an action of an older SDK", undefined, [{ label: "", callAction }], undefined, true],
    ["a second button", undefined, [undefined, { label: "", callAction }], undefined, true],
    ["block data in place of a button", undefined, [null, "x"] as never, undefined, false],
    ["a step that waits", undefined, [], true, true],
  ])("with %s", (_, close, buttons, isStepWaiting, expected) => {
    expect(canLeave({ close, buttons, isStepWaiting })).toBe(expected);
  });
});
