import { describe, expect, it, vi } from "vitest";
import {
  getAssignableElementProps,
  isAssignableElementProperty,
  omitReactReservedProps,
  setElementProperty,
} from "./element-props";
import { log } from "./log";

class PlainElement extends HTMLElement {}
customElements.define("test-plain-element", PlainElement);

class AccessorElement extends HTMLElement {
  private _id = "";
  get id(): string {
    return this._id;
  }
  set id(value: string) {
    this._id = value;
  }
}
customElements.define("test-accessor-element", AccessorElement);

class InstanceFieldElement extends HTMLElement {
  close = (): void => undefined;
  constructor() {
    super();
    Object.defineProperty(this, "style", { value: "", writable: true });
  }
}
customElements.define("test-instance-field-element", InstanceFieldElement);

// Shaped like a Lit element: `updateComplete` and `@query()` fields are getters, `render` a method
class ComponentMembersElement extends HTMLElement {
  get updateComplete(): Promise<boolean> {
    return Promise.resolve(true);
  }
  render(): string {
    return "";
  }
}
customElements.define("test-component-members-element", ComponentMembersElement);

class RejectingSetterElement extends HTMLElement {
  set mode(_value: unknown) {
    throw new TypeError("rejected");
  }
}
customElements.define("test-rejecting-setter-element", RejectingSetterElement);

// Shaped like a Lit element: reactive properties are listed in `elementProperties`
class ReactiveElement extends HTMLElement {
  static elementProperties = new Map<string, { state?: boolean }>([
    ["heading", {}],
    ["_open", { state: true }],
  ]);
  heading = "";
  _open = false;
}
customElements.define("test-reactive-element", ReactiveElement);

describe("isAssignableElementProperty", () => {
  const plain = new PlainElement();

  it.each([
    "innerHTML",
    "outerHTML",
    "style",
    "className",
    "classList",
    "id",
    "dataset",
    "children",
    "tagName",
    "ELEMENT_NODE",
    "__proto__",
    "toString",
    "remove",
    "click",
  ])("should refuse built-in property %j", (key) => {
    expect(isAssignableElementProperty(plain, key)).toBe(false);
  });

  it.each(["title", "hidden", "text", "body", "onClose", "onboardingStep", "continue", "close"])(
    "should allow %j",
    (key) => {
      expect(isAssignableElementProperty(plain, key)).toBe(true);
    },
  );

  it("should allow unsafe names the component defines itself", () => {
    expect(isAssignableElementProperty(new AccessorElement(), "id")).toBe(true);
    expect(isAssignableElementProperty(new AccessorElement(), "innerHTML")).toBe(false);
    expect(isAssignableElementProperty(new InstanceFieldElement(), "style")).toBe(true);
  });

  it("should refuse internal state of reactive elements", () => {
    const element = new ReactiveElement();
    expect(isAssignableElementProperty(element, "heading")).toBe(true);
    expect(isAssignableElementProperty(element, "_open")).toBe(false);
  });

  it("should refuse getters without a setter and methods of the component", () => {
    const element = new ComponentMembersElement();
    expect(isAssignableElementProperty(element, "updateComplete")).toBe(false);
    expect(isAssignableElementProperty(element, "render")).toBe(false);
  });

  it("should allow fields defined on the instance, functions included", () => {
    expect(isAssignableElementProperty(new InstanceFieldElement(), "close")).toBe(true);
  });

  it("should refuse constructor, which Lit reads its reactive properties from", () => {
    expect(isAssignableElementProperty(new ReactiveElement(), "constructor")).toBe(false);
    expect(isAssignableElementProperty(plain, "constructor")).toBe(false);
  });
});

describe("setElementProperty", () => {
  it("should set the property", () => {
    const element = new PlainElement();
    setElementProperty(element, "title", "Title");
    expect(element.title).toBe("Title");
  });

  it("should skip a value the setter rejects and warn once", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const element = new RejectingSetterElement();
    expect(() => setElementProperty(element, "mode", "invalid")).not.toThrow();
    setElementProperty(element, "mode", "invalid");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("getAssignableElementProps", () => {
  it("should return no props for undefined", () => {
    expect(getAssignableElementProps(new PlainElement(), undefined)).toEqual({});
  });
  it("should ignore a __proto__ key", () => {
    const props = JSON.parse(
      '{"__proto__": {"innerHTML": "<img src=x>"}, "text": "Text"}',
    ) as Record<string, unknown>;

    const result = getAssignableElementProps(new PlainElement(), props);

    expect(Object.keys(result)).toEqual(["text"]);
    expect("innerHTML" in result).toBe(false);
  });

  it("should keep allowed props and warn once about each refused one", () => {
    const warn = vi.spyOn(log, "warn");
    const close = (): void => undefined;
    const props = {
      title: "Title",
      text: "Text",
      close,
      innerHTML: "<img src=x onerror=alert(1)>",
      style: "position: fixed",
    };

    expect(getAssignableElementProps(new PlainElement(), props)).toEqual({
      title: "Title",
      text: "Text",
      close,
    });
    getAssignableElementProps(new PlainElement(), props);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]?.[0]).toContain('"innerHTML"');
    expect(warn.mock.calls[0]?.[0]).toContain("<test-plain-element>");
    expect(warn.mock.calls[1]?.[0]).toContain('"style"');
  });
});

describe("omitReactReservedProps", () => {
  it("should remove key, ref and dangerouslySetInnerHTML", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const props = {
      title: "Title",
      key: "key",
      ref: "ref",
      dangerouslySetInnerHTML: { __html: "<img src=x onerror=alert(1)>" },
    };
    expect(omitReactReservedProps(props)).toEqual({ title: "Title" });
    expect(props.ref).toBe("ref");
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });

  it("should return the same object when nothing is reserved", () => {
    const props = { title: "Title", __flows: {} };
    expect(omitReactReservedProps(props)).toBe(props);
  });
});
