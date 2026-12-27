import { afterEach, describe, expect, it } from "vitest";
import { moveFocusToDialog, moveRadioFocus } from "./keyboard";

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
