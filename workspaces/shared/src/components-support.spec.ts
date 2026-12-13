import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FlowsGlobals {
  __flows_htmlAllowlist?: unknown;
  __flows_allowedLinkDomains?: unknown;
  __flows_componentsSanitizeHtml?: boolean;
}
const flowsWindow = window as FlowsGlobals;

// The warning is logged once per page, load a fresh module for every test
const load = async () => {
  vi.resetModules();
  const { log } = await import("./log");
  const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
  const module = await import("./components-support");
  return { ...module, warn };
};

describe("warnIfComponentsIgnoreContentOptions", () => {
  beforeEach(() => {
    delete flowsWindow.__flows_htmlAllowlist;
    delete flowsWindow.__flows_allowedLinkDomains;
    delete flowsWindow.__flows_componentsSanitizeHtml;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should warn once when the options are set and the components package doesn't apply them", async () => {
    const { warnIfComponentsIgnoreContentOptions, warn } = await load();
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    warnIfComponentsIgnoreContentOptions("BasicsV2Tooltip", "@flows/react-components");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("@flows/react-components"));
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("sanitizeHtml from @flows/react/sanitize."),
    );
  });

  it("should warn for htmlAllowlist too", async () => {
    const { warnIfComponentsIgnoreContentOptions, warn } = await load();
    flowsWindow.__flows_htmlAllowlist = "strict";
    warnIfComponentsIgnoreContentOptions("BasicsV2Card", "@flows/js-components");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("@flows/js-components"));
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("sanitizeHtml from @flows/js/sanitize."),
    );
  });

  it("should not warn when the components package applies the options", async () => {
    const { warnIfComponentsIgnoreContentOptions, markComponentsSanitizeHtml, warn } = await load();
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    markComponentsSanitizeHtml();
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    expect(warn).not.toHaveBeenCalled();
  });

  it("should warn when HTML clobbers the flag with an element id", async () => {
    const { warnIfComponentsIgnoreContentOptions, warn } = await load();
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    // What browsers return for `window[id]` when an element has that id (jsdom doesn't do this)
    const element = document.createElement("p");
    element.id = "__flows_componentsSanitizeHtml";
    (flowsWindow as Record<string, unknown>).__flows_componentsSanitizeHtml = element;
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("should not warn for the deprecated preset alone, older packages render like it", async () => {
    const { warnIfComponentsIgnoreContentOptions, warn } = await load();
    flowsWindow.__flows_htmlAllowlist = "deprecated";
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    expect(warn).not.toHaveBeenCalled();
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("should not warn without the options or for custom components", async () => {
    const { warnIfComponentsIgnoreContentOptions, warn } = await load();
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    flowsWindow.__flows_allowedLinkDomains = null;
    warnIfComponentsIgnoreContentOptions("BasicsV2Modal", "@flows/react-components");
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    warnIfComponentsIgnoreContentOptions("MyBanner", "@flows/react-components");
    expect(warn).not.toHaveBeenCalled();
  });
});
