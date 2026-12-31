import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createOverlayRef,
  isOverlayReplaced,
  isOverlayShown,
  listenToAllClicks,
  positionOverlay,
  updateBlockingOverlay,
} from "./overlay";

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

describe("presses on an overlay", () => {
  const PRESSES = ["pointerdown", "mousedown", "touchstart", "touchend", "click", "contextmenu"];
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => {
      cleanup();
    });
    document.body.innerHTML = "";
  });

  const showOverlay = (): HTMLElement => {
    const overlay = document.body.appendChild(getOverlay());
    const ref = createOverlayRef();
    ref(overlay);
    cleanups.push(() => {
      ref(null);
    });
    return overlay;
  };
  const press = (element: Element, type: string): Event => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, composed: true });
    element.dispatchEvent(event);
    return event;
  };
  const listen = (type: string): ReturnType<typeof vi.fn> => {
    const listener = vi.fn<(event: Event) => void>();
    for (const capture of [true, false]) {
      document.addEventListener(type, listener, capture);
      cleanups.push(() => {
        document.removeEventListener(type, listener, capture);
      });
    }
    return listener;
  };

  it.each(PRESSES)("hides %s from the page", (type) => {
    const overlay = showOverlay();
    const listener = listen(type);
    press(overlay, type);
    expect(listener).not.toHaveBeenCalled();
    press(document.body, type);
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it.each(["pointerup", "mouseup", "pointermove"])("lets %s through for a drag", (type) => {
    const overlay = showOverlay();
    const listener = listen(type);
    press(overlay, type);
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it("keeps the focus only for presses on an overlay", () => {
    const overlay = showOverlay();
    expect(press(overlay, "mousedown").defaultPrevented).toBe(true);
    expect(press(document.body, "mousedown").defaultPrevented).toBe(false);
  });
  it("hides a press in a shadow root", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const overlay = showOverlay();
    host.attachShadow({ mode: "open" }).append(overlay);
    const listener = listen("click");
    press(overlay, "click");
    expect(listener).not.toHaveBeenCalled();
  });
  it("hides a press on a part of an overlay", () => {
    const part = showOverlay().appendChild(getOverlay());
    const listener = listen("click");
    press(part, "click");
    expect(listener).not.toHaveBeenCalled();
  });
  it("stops when the last overlay goes away", () => {
    const listener = listen("click");
    const first = document.body.appendChild(getOverlay());
    const firstRef = createOverlayRef();
    firstRef(first);
    const second = showOverlay();
    firstRef(null);
    press(second, "click");
    expect(listener).not.toHaveBeenCalled();
    press(first, "click");
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it("lets only the top overlay block the page", async () => {
    const getBlocking = () =>
      overlays.map((overlay) => overlay.style.getPropertyValue("--flows-overlay-pointerEvents"));
    const getTarget = (length: number) => ({
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      getClientRects: () => ({ length }),
    });
    const overlays = [showOverlay(), showOverlay()];
    await Promise.resolve();
    expect(getBlocking()).toEqual(["none", "auto"]);
    positionOverlay(overlays[1]!, getTarget(0));
    expect(getBlocking()).toEqual(["auto", "none"]);
    positionOverlay(overlays[1]!, getTarget(1));
    expect(getBlocking()).toEqual(["none", "auto"]);
  });
  it("skips an overlay that must not block the page", () => {
    const overlays = [showOverlay(), showOverlay()];
    const getBlocking = () =>
      overlays.map((overlay) => overlay.style.getPropertyValue("--flows-overlay-pointerEvents"));
    overlays[1]!.dataset.blocking = "false";
    updateBlockingOverlay();
    expect(getBlocking()).toEqual(["auto", "none"]);
    overlays[0]!.dataset.blocking = "false";
    updateBlockingOverlay();
    expect(getBlocking()).toEqual(["none", "none"]);
    overlays[1]!.dataset.blocking = "true";
    updateBlockingOverlay();
    expect(getBlocking()).toEqual(["none", "auto"]);
  });
  it("passes clicks on an overlay to listenToAllClicks", () => {
    const overlay = showOverlay();
    const listener = vi.fn<(event: Event) => void>();
    const cleanup = listenToAllClicks(listener);
    press(overlay, "click");
    expect(listener).toHaveBeenCalledTimes(1);
    press(document.body, "click");
    expect(listener).toHaveBeenCalledTimes(2);
    cleanup();
    press(overlay, "click");
    press(document.body, "click");
    expect(listener).toHaveBeenCalledTimes(2);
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
  it("passes the light area to the elements that block clicks around it", () => {
    const overlay = getOverlay();
    positionOverlay(overlay, {
      getBoundingClientRect: () => ({ top: 10, left: 20, width: 200, height: 50 }),
    });
    const sides = ["top", "right", "bottom", "left"].map((side) =>
      overlay.style.getPropertyValue(`--flows-overlay-${side}`),
    );
    expect(sides).toEqual(["10px", "220px", "60px", "20px"]);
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
  it("hides the overlay while the target has no box", () => {
    const overlay = getOverlay();
    const getTarget = (length: number) => ({
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      getClientRects: () => ({ length }),
    });
    expect(isOverlayShown(null)).toBe(false);
    positionOverlay(overlay, getTarget(0));
    expect(isOverlayShown(overlay)).toBe(false);
    positionOverlay(overlay, getTarget(1));
    expect(isOverlayShown(overlay)).toBe(true);
  });
});
