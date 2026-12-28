import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOverlayRef, isOverlayReplaced, positionOverlay } from "./overlay";

const getOverlay = (): HTMLElement => document.createElement("div");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("createOverlayRef", () => {
  it("lets the first overlay fade in", () => {
    const overlay = getOverlay();
    createOverlayRef()(overlay);
    expect(overlay.style.animation).toBe("");
  });
  it.each([null, undefined])("shows an overlay at once after another one (%s)", (removed) => {
    const ref = createOverlayRef();
    ref(getOverlay());
    ref(removed);
    vi.advanceTimersToNextFrame();
    const overlay = getOverlay();
    createOverlayRef()(overlay);
    expect(overlay.style.animation).toBe("none");
  });
  it("lets an overlay fade in when the page was bright before", () => {
    const ref = createOverlayRef();
    ref(getOverlay());
    ref(null);
    expect(isOverlayReplaced()).toBe(true);
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    expect(isOverlayReplaced()).toBe(false);
    const overlay = getOverlay();
    createOverlayRef()(overlay);
    expect(overlay.style.animation).toBe("");
  });
  it("lets an overlay fade in on top of another one", () => {
    createOverlayRef()(getOverlay());
    const overlay = getOverlay();
    createOverlayRef()(overlay);
    expect(overlay.style.animation).toBe("");
  });
  it("lets an element fade in that is detached and attached again", () => {
    const ref = createOverlayRef();
    const overlay = getOverlay();
    ref(overlay);
    ref(null);
    ref(overlay);
    expect(overlay.style.animation).toBe("");
  });
  it("ignores a component without an overlay", () => {
    createOverlayRef()(null);
    expect(isOverlayReplaced()).toBe(false);
  });
});

describe("positionOverlay", () => {
  const position = (top: number, left: number): string[] => {
    const overlay = getOverlay();
    positionOverlay(overlay, {
      getBoundingClientRect: () => ({ top, left, width: 200, height: 50 }),
    });
    const { style } = overlay;
    return [style.top, style.left, style.width, style.height];
  };

  it("puts the overlay around the target", () => {
    expect(position(10, 20)).toEqual(["10px", "20px", "200px", "50px"]);
    expect(position(-30, -40)).toEqual(["-30px", "-40px", "200px", "50px"]);
  });
  it("stays close to the window when the target is far away", () => {
    const { innerHeight, innerWidth } = window;
    expect(position(20_000, 20_000)).toEqual([
      `${innerHeight + 1000}px`,
      `${innerWidth + 1000}px`,
      "200px",
      "50px",
    ]);
    expect(position(-20_000, -20_000)).toEqual(["-1050px", "-1200px", "200px", "50px"]);
  });
});
