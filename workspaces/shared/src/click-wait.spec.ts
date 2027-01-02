import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelClickWait, finishClickWait, isFinishingTour } from "./click-wait";
import type { Block, TourStep } from "./types";

describe("finishClickWait", () => {
  const finish = vi.fn<() => void>();
  let button: HTMLButtonElement;
  const wait = (event: Event): void => {
    finishClickWait("tour", event, finish);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    button = document.createElement("button");
    document.body.append(button);
    document.addEventListener("click", wait, { capture: true, once: true });
  });
  afterEach(() => {
    document.removeEventListener("click", wait, true);
    vi.runAllTimers();
    vi.useRealTimers();
    button.remove();
    finish.mockClear();
  });

  it("finishes after the listeners of the page", () => {
    const listener = vi.fn<() => void>(() => {
      expect(finish).not.toHaveBeenCalled();
    });
    button.addEventListener("click", listener, { once: true });
    button.click();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    button.click();
    expect(finish).toHaveBeenCalledTimes(1);
  });
  it("finishes when the page stops the click", () => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
    });
    button.click();
    expect(finish).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(finish).toHaveBeenCalledTimes(1);
  });
  it("does nothing when a button of the step was clicked", () => {
    button.addEventListener("click", () => {
      cancelClickWait("other tour");
      cancelClickWait("tour");
    });
    button.click();
    vi.runAllTimers();
    expect(finish).not.toHaveBeenCalled();
  });
  it("waits for its own click", () => {
    const other = document.createElement("button");
    document.body.append(other);
    button.addEventListener("click", () => {
      other.click();
      expect(finish).not.toHaveBeenCalled();
    });
    button.click();
    other.remove();
    expect(finish).toHaveBeenCalledTimes(1);
  });
  it("tells that a tour ends only in its last step", () => {
    const tour = { id: "tour", tourBlocks: [{}, {}] as TourStep[] } as Block;
    const states: boolean[] = [];
    button.addEventListener("click", () => {
      states.push(isFinishingTour(tour, 0), isFinishingTour(tour, 1));
      states.push(isFinishingTour({ ...tour, id: "other" }, 1));
    });
    expect(isFinishingTour(tour, 1)).toBe(false);
    button.click();
    expect(states).toEqual([false, true, false]);
    expect(isFinishingTour(tour, 1)).toBe(false);
  });
});
