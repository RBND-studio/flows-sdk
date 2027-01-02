import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPressHold, type PressHold } from "./press-hold";

describe("createPressHold", () => {
  let element: HTMLElement;
  let hold: PressHold;
  let disconnect: () => void;
  const onRelease = vi.fn<() => void>();

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="element"><button></button></div>';
    element = document.querySelector("#element")!;
    hold = createPressHold(() => element, onRelease);
    disconnect = hold.connect();
  });
  afterEach(() => {
    disconnect();
    vi.useRealTimers();
    onRelease.mockClear();
  });

  const send = (type: string, target: Element = element.firstElementChild!, button = 0): void => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true, button }));
  };

  it("lasts from the start of a press until the click is handled", () => {
    const states: boolean[] = [];
    document.addEventListener("pointerdown", () => states.push(hold.isActive()), { once: true });
    element.addEventListener("click", () => states.push(hold.isActive()), { once: true });
    expect(hold.isActive()).toBe(false);
    send("pointerdown");
    send("pointerup");
    send("click");
    expect(states).toEqual([true, true]);
    expect(onRelease).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(hold.isActive()).toBe(false);
    expect(onRelease).toHaveBeenCalledTimes(1);
  });
  it("ends when no click comes", () => {
    send("pointerdown");
    vi.advanceTimersByTime(10_000);
    expect(hold.isActive()).toBe(true);
    send("pointerup", document.body);
    vi.advanceTimersByTime(499);
    expect(hold.isActive()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hold.isActive()).toBe(false);
  });
  it.each(["pointercancel", "contextmenu", "dragstart"])("ends with %s", (type) => {
    send("pointerdown");
    send(type);
    expect(hold.isActive()).toBe(false);
    expect(onRelease).toHaveBeenCalledTimes(1);
  });
  it("ends with a press on something else", () => {
    send("pointerdown");
    send("pointerdown", document.body);
    expect(hold.isActive()).toBe(false);
  });
  it("lasts when the page clicks something else during the press", () => {
    send("pointerdown");
    send("click", document.body);
    vi.advanceTimersByTime(1000);
    expect(hold.isActive()).toBe(true);
  });
  it("starts again with a quick second press", () => {
    send("pointerdown");
    send("click");
    send("pointerdown");
    vi.advanceTimersByTime(1000);
    expect(hold.isActive()).toBe(true);
  });
  it("ignores other presses", () => {
    send("pointerdown", document.body);
    send("pointerdown", element, 2);
    // From the keyboard
    send("click");
    vi.advanceTimersByTime(1000);
    expect(hold.isActive()).toBe(false);
    expect(onRelease).not.toHaveBeenCalled();
  });
  it("stops without a release when the component goes away", () => {
    send("pointerdown");
    send("click");
    disconnect();
    expect(hold.isActive()).toBe(false);
    vi.advanceTimersByTime(1000);
    send("pointerdown");
    expect(hold.isActive()).toBe(false);
    expect(onRelease).not.toHaveBeenCalled();
  });
});
