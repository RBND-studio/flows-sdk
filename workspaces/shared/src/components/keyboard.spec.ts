import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ClosableComponent,
  closeOnEscape,
  createDialogFocus,
  moveRadioFocus,
} from "./keyboard";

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

describe("createDialogFocus", () => {
  const renderDialog = (): ReturnType<typeof createDialogFocus> => {
    render(
      '<button id="page"></button><input id="other" /><div id="dialog" tabindex="-1"><button id="inside"></button></div>',
    );
    const dialogFocus = createDialogFocus();
    get("dialog").addEventListener("focusin", dialogFocus.handleFocusIn);
    get("page").focus();
    return dialogFocus;
  };

  it("moves the focus back when the dialog closes", () => {
    const dialogFocus = renderDialog();
    dialogFocus.take(get("dialog"));
    expect(document.activeElement).toBe(get("dialog"));
    get("dialog").remove();
    dialogFocus.restore();
    expect(document.activeElement).toBe(get("page"));
  });
  it("keeps the focus where the user moved it", () => {
    const dialogFocus = renderDialog();
    dialogFocus.take(get("dialog"));
    get("other").focus();
    dialogFocus.restore();
    expect(document.activeElement).toBe(get("other"));
  });
  it("moves the focus back to the page after several steps", () => {
    const dialogFocus = renderDialog();
    dialogFocus.take(get("dialog"));
    get("inside").focus();
    dialogFocus.take(get("dialog"));
    expect(document.activeElement).toBe(get("dialog"));
    dialogFocus.restore();
    expect(document.activeElement).toBe(get("page"));
  });
  it("moves the focus back to the page when the user moved it into the dialog before", () => {
    const dialogFocus = renderDialog();
    get("inside").focus();
    dialogFocus.take(get("dialog"));
    dialogFocus.restore();
    expect(document.activeElement).toBe(get("page"));
  });
  it("leaves the focus alone when the dialog never took it", () => {
    const dialogFocus = renderDialog();
    get("inside").focus();
    dialogFocus.restore();
    expect(document.activeElement).toBe(get("inside"));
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

describe("closeOnEscape", () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => {
      cleanup();
    });
  });

  const PAGE =
    '<input id="page" /><div id="first"><button id="inside"></button></div><div id="second"></div>';
  const add = (
    id: string,
    component: Partial<ClosableComponent> = {},
  ): ReturnType<typeof vi.fn> => {
    const close = vi.fn<() => void>();
    cleanups.push(
      closeOnEscape({
        getElement: () => document.getElementById(id),
        hasOverlay: () => true,
        getClose: () => close,
        ...component,
      }),
    );
    return close;
  };

  it("closes a component with an overlay", () => {
    render(PAGE);
    const close = add("first");
    expect(press("a").defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(press("Escape").defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("closes a component without an overlay only when it has the focus", () => {
    render(PAGE);
    const close = add("first", { hasOverlay: () => false });
    get("page").focus();
    expect(press("Escape").defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
    get("inside").focus();
    press("Escape");
    expect(close).toHaveBeenCalledTimes(1);
  });
  it.each([undefined, "alert(1)"])("ignores a component that closes with %j", (close) => {
    render(PAGE);
    add("first", { getClose: () => close });
    expect(press("Escape").defaultPrevented).toBe(false);
  });
  it("ignores a component that shows nothing", () => {
    render(PAGE);
    const close = add("missing");
    const closeFirst = add("first");
    press("Escape");
    expect(close).not.toHaveBeenCalled();
    expect(closeFirst).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["the page used the key", {}, true],
    ["it cancels the input of an IME", { isComposing: true }, false],
    ["the key is held down", { repeat: true }, false],
  ])("does nothing when %s", (_, init, isUsed) => {
    render(PAGE);
    const close = add("first");
    get("page").focus();
    if (isUsed)
      get("page").addEventListener("keydown", (event) => {
        event.preventDefault();
      });
    press("Escape", init);
    expect(close).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "closes only the last component in the page (added last: %s)",
    (isLast) => {
      render(PAGE);
      const ids = isLast ? ["first", "second"] : ["second", "first"];
      const closes = new Map(ids.map((id) => [id, add(id)]));
      press("Escape");
      expect(closes.get("second")).toHaveBeenCalledTimes(1);
      expect(closes.get("first")).not.toHaveBeenCalled();
    },
  );
  it("closes nothing below a component that can't be closed", () => {
    render(PAGE);
    const close = add("first");
    add("second", { getClose: () => undefined });
    expect(press("Escape").defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
  it("closes the component below one that the user can't leave", () => {
    render(PAGE);
    const close = add("first");
    add("second", { canLeave: () => false, getClose: () => undefined });
    press("Escape");
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("lets a window listener keep the key that the page adds later", () => {
    render(PAGE);
    const close = add("first");
    const keepKey = vi.fn<(event: Event) => void>((event) => {
      event.preventDefault();
    });
    window.addEventListener("keydown", keepKey);
    press("Escape");
    press("Escape");
    expect(close).not.toHaveBeenCalled();
    window.removeEventListener("keydown", keepKey);
    press("Escape");
    expect(keepKey).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("reacts once to the press after one that the page stopped", () => {
    render(PAGE);
    const close = add("first");
    const stop = (event: Event): void => {
      event.stopPropagation();
    };
    document.addEventListener("keydown", stop);
    press("Escape");
    document.removeEventListener("keydown", stop);
    press("a");
    expect(close).not.toHaveBeenCalled();
    press("Escape");
    expect(close).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["open hint above", true, "true", "page", 0],
    ["open hint above and the focus in the component", true, "true", "inside", 1],
    ["closing hint above", true, "false", "page", 1],
    ["open hint below", false, "true", "page", 1],
  ])("with an %s", (_, isAbove, isOpen, focused, count) => {
    const hint = `<div class="flows_basicsV2_hint_tooltip" data-open="${isOpen}"></div>`;
    render(isAbove ? PAGE + hint : hint + PAGE);
    const close = add("first");
    get(focused).focus();
    press("Escape");
    expect(close).toHaveBeenCalledTimes(count);
  });
  it("closes a component with an overlay before a card with the focus", () => {
    render('<div id="overlay"></div><div id="card"><button id="button"></button></div>');
    const closeCard = add("card", { hasOverlay: () => false, isInline: true });
    const closeOverlay = add("overlay");
    get("button").focus();
    press("Escape");
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    expect(closeCard).not.toHaveBeenCalled();
  });
  it.each([
    ["above", 0],
    ["below", 1],
  ])("leaves the key to a survey with the focus only when it's %s", (position, count) => {
    const survey =
      '<div class="flows_basicsV2_survey_popover"><textarea id="answer"></textarea></div>';
    const tooltip = '<div id="tooltip"></div>';
    render(position === "above" ? tooltip + survey : survey + tooltip);
    const close = add("tooltip");
    get("answer").focus();
    press("Escape");
    expect(close).toHaveBeenCalledTimes(count);
  });
  it("stops after the cleanup", () => {
    render(PAGE);
    const close = add("first");
    cleanups.splice(0).forEach((cleanup) => {
      cleanup();
    });
    expect(press("Escape").defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
});
