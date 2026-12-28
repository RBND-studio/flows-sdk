import { afterEach, describe, expect, it } from "vitest";
import { createDialogFocus, moveRadioFocus } from "./keyboard";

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
