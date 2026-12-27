import { afterEach, describe, expect, it } from "vitest";
import { createActionBase } from "./component-props-shared";

const setAllowedLinkDomains = (value: unknown): void => {
  (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains = value;
};

const createAction = (url: string | undefined) =>
  createActionBase({
    propMeta: { key: "action", type: "action", value: { label: "Open", url } },
    userProperties: { host: "evil.com" },
  });

describe("createActionBase", () => {
  afterEach(() => {
    setAllowedLinkDomains(undefined);
  });

  it("should keep any safe url without allowedLinkDomains", () => {
    expect(createAction("https://evil.com").url).toBe("https://evil.com");
  });

  // The API document doesn't describe action values, so the type doesn't include `null`
  it.each([undefined, null as unknown as undefined])("should leave out the url %s", (url) => {
    expect(createAction(url)).not.toHaveProperty("url");
  });

  it("should drop urls to domains that are not allowed, after templating", () => {
    setAllowedLinkDomains(["customer.com"]);
    expect(createAction("https://customer.com/help").url).toBe("https://customer.com/help");
    expect(createAction("https://evil.com").url).toBeUndefined();
    expect(createAction("https://{{ host }}/login").url).toBeUndefined();
    expect(createAction("https://customer.com@{{ host }}/login").url).toBeUndefined();
    expect(createAction("/settings").url).toBe("/settings");
  });
});
