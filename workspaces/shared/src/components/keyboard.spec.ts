import { afterEach, describe, expect, it, vi } from "vitest";
import { closeOnEscape, keepFocusInDialog, moveFocusToDialog, moveRadioFocus } from "./keyboard";

const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
};
const render = (html: string): void => {
  document.body.innerHTML = html;
};
const get = (id: string): HTMLElement => document.getElementById(id)!;

afterEach(() => {
  render("");
});

describe("closeOnEscape", () => {
  const cleanups: (() => void)[] = [];
  const register = (id: string, close: unknown): void => {
    cleanups.push(closeOnEscape({ getElements: () => [get(id)], getClose: () => close }));
  };
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it("closes while nothing is focused or the focus is inside", () => {
    render('<div id="a"><button id="inside"></button></div>');
    const close = vi.fn<() => void>();
    register("a", close);
    expect(press("Escape").defaultPrevented).toBe(true);
    get("inside").focus();
    press("Escape");
    expect(close).toHaveBeenCalledTimes(2);
  });
  it("leaves Escape to the page while the focus is there", () => {
    render('<div id="a"></div><input id="page" />');
    const close = vi.fn<() => void>();
    register("a", close);
    get("page").focus();
    expect(press("Escape").defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
  it("closes only the newest component", () => {
    render('<div id="a"></div><div id="b"></div>');
    const [closeA, closeB] = [vi.fn<() => void>(), vi.fn<() => void>()];
    register("a", closeA);
    register("b", closeB);
    press("Escape");
    expect(closeA).not.toHaveBeenCalled();
    expect(closeB).toHaveBeenCalledTimes(1);
  });
  it("closes the component with the focus before a newer one", () => {
    render('<div id="a"><button id="inside"></button></div><div id="b"></div>');
    const [closeA, closeB] = [vi.fn<() => void>(), vi.fn<() => void>()];
    register("a", closeA);
    register("b", closeB);
    get("inside").focus();
    press("Escape");
    expect(closeA).toHaveBeenCalledTimes(1);
    expect(closeB).not.toHaveBeenCalled();
  });
  it("skips components that can't be closed, also when block data has a string", () => {
    render('<div id="a"></div><div id="b"></div><div id="c"></div>');
    const close = vi.fn<() => void>();
    register("a", close);
    register("b", undefined);
    register("c", "alert(1)");
    press("Escape");
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("closes nothing more while the key is held", () => {
    render('<div id="a"></div>');
    const close = vi.fn<() => void>();
    register("a", close);
    press("Escape", { repeat: true });
    expect(close).not.toHaveBeenCalled();
  });
  it("keeps a component open while a field with text has the focus", () => {
    render('<div id="a"><textarea id="field"></textarea></div>');
    const close = vi.fn<() => void>();
    register("a", close);
    const field = get("field") as HTMLTextAreaElement;
    field.focus();
    field.value = "Answer";
    press("Escape");
    expect(close).not.toHaveBeenCalled();
    field.value = "";
    press("Escape");
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("ignores other keys, handled events, text composition and removed components", () => {
    render('<div id="a"></div>');
    const close = vi.fn<() => void>();
    register("a", close);
    press("Enter");
    press("Escape", { isComposing: true });
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    event.preventDefault();
    document.body.dispatchEvent(event);
    for (const cleanup of cleanups.splice(0)) cleanup();
    press("Escape");
    expect(close).not.toHaveBeenCalled();
  });
});

describe("moveFocusToDialog", () => {
  it("moves the focus back when the dialog closes", () => {
    render('<button id="page"></button><div id="dialog" tabindex="-1"></div>');
    get("page").focus();
    const restore = moveFocusToDialog(get("dialog"));
    expect(document.activeElement).toBe(get("dialog"));
    get("dialog").remove();
    restore();
    expect(document.activeElement).toBe(get("page"));
  });
  it("keeps the focus where the user moved it", () => {
    render('<button id="page"></button><input id="other" /><div id="dialog" tabindex="-1"></div>');
    get("page").focus();
    const restore = moveFocusToDialog(get("dialog"));
    get("other").focus();
    restore();
    expect(document.activeElement).toBe(get("other"));
  });
});

describe("keepFocusInDialog", () => {
  const setup = (html: string): void => {
    render(`<div id="dialog" tabindex="-1">${html}</div>`);
    get("dialog").addEventListener("keydown", (event) => {
      keepFocusInDialog(get("dialog"), event);
    });
  };

  it("wraps at both ends and ignores disabled buttons", () => {
    setup(
      '<a id="first" href="/">a</a><button id="last"></button><button id="off" disabled></button>',
    );
    get("last").focus();
    expect(press("Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get("first"));
    press("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(get("last"));
    get("dialog").focus();
    press("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(get("last"));
  });
  it("leaves Tab to the browser between the ends and without anything to focus", () => {
    setup('<button id="first"></button><button id="last"></button>');
    get("first").focus();
    expect(press("Tab").defaultPrevented).toBe(false);
    setup("");
    get("dialog").focus();
    expect(press("Tab").defaultPrevented).toBe(false);
  });
});

describe("moveRadioFocus", () => {
  it("moves between the options, wraps and leaves a text field alone", () => {
    render(
      '<div id="group"><button id="a" role="radio"></button><button id="b" role="radio"></button><input id="text" /></div>',
    );
    get("group").addEventListener("keydown", (event) => {
      moveRadioFocus(get("group"), event);
    });
    get("a").focus();
    press("ArrowDown");
    expect(document.activeElement).toBe(get("b"));
    press("ArrowRight");
    expect(document.activeElement).toBe(get("a"));
    press("ArrowUp");
    expect(document.activeElement).toBe(get("b"));
    expect(press("a").defaultPrevented).toBe(false);
    expect(press("ArrowLeft", { altKey: true }).defaultPrevented).toBe(false);
    get("text").focus();
    expect(press("ArrowLeft").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(get("text"));
  });
});
