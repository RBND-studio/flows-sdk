// cspell:words Fevil Fguide
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSafeUrl, isSafeUrl } from "./url";
import { log } from "./log";

describe("isSafeUrl", () => {
  it.each([
    "https://example.com",
    "http://example.com/path?query=1#hash",
    "HTTPS://EXAMPLE.COM",
    "mailto:hello@flows.sh",
    "MailTo:hello@flows.sh",
    "/about",
    "/about?search=test#section",
    "?search=test",
    "#section",
    "about",
    "./about",
    "../about",
    "/test@flows.sh",
    "/docs//guide",
    "/docs/%2Fguide",
    // A missing user property in `https://example.com/{{ user.team }}/profile`
    "https://example.com//profile",
    "https://example.com/docs//guide",
    "/50%",
    "?next=//example.com",
    "",
  ])("should allow %j", (value) => {
    expect(isSafeUrl(value)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "JAVASCRIPT:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "java\rscript:alert(1)",
    "  javascript:alert(1)",
    "\tjavascript:alert(1)",
    "\n\njavascript:alert(1)",
    "\u0000javascript:alert(1)",
    "\u0001\u001fjavascript:alert(1)",
    " \u0009\u000a\u000c\u000djavascript:alert(1)",
    "javascript:alert(1)  ",
    "javascript://%0A%20alert(1)",
    "javascript:/*/https://example.com*/alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "DATA:text/html,<script>alert(1)</script>",
    "vbscript:alert(1)",
    "VBScript:alert(1)",
    "file:///etc/passwd",
    "blob:https://example.com/uuid",
    "ftp://example.com",
    "//example.com",
    "//example.com/path",
    "\\\\example.com",
    "/\\example.com",
    "\\/example.com",
    "/\t/example.com",
    " //example.com",
    // Paths that normalize to `//example.com`
    "/.//example.com",
    "/./\\example.com",
    "/a/..//example.com",
    "..//example.com",
    "/%2e//example.com",
    // Absolute URLs with such a path, and paths that get one once `%2F` and `%5C` are decoded
    "https://example.com//evil.example",
    "https://example.com//2130706433/login",
    "https://example.com//[::1]/login",
    "https:/.//evil.example",
    "https:/a/..//evil.example",
    "/%2F%2Fevil.example/login",
    "/%2f/evil.example",
    "/%5C/evil.example",
    "/%2e%2F/evil.example",
    // The host that relative URLs are resolved against
    "/.//flows-relative-url.invalid/login",
  ])("should block %j", (value) => {
    expect(isSafeUrl(value)).toBe(false);
  });

  it("should not take long for a path that repeats the host relative URLs are resolved against", () => {
    const parse = vi.spyOn(globalThis, "URL");
    expect(isSafeUrl(`/.${"//flows-relative-url.invalid".repeat(60)}`)).toBe(false);
    expect(parse.mock.calls.length).toBeLessThan(10);
    parse.mockRestore();
  });

  it("should block a URL over 2000 characters without parsing it", () => {
    const parse = vi.spyOn(globalThis, "URL");
    for (const start of ["https://example.com/", "/", "mailto:hello@flows.sh?body="]) {
      expect(isSafeUrl(start.padEnd(2000, "a"))).toBe(true);
      parse.mockClear();
      expect(isSafeUrl(start.padEnd(2001, "a"))).toBe(false);
      expect(parse).not.toHaveBeenCalled();
    }
    parse.mockRestore();
  });
});

describe("getSafeUrl", () => {
  // `new URL()` reads an object as "[object Object]", a relative URL, but a router link like
  // `next/link` builds a URL from its properties
  it.each<unknown>([
    { protocol: "https", host: "evil.example", pathname: "/login" },
    { protocol: "javascript:", pathname: "alert(1)" },
    { toString: null, valueOf: null },
    ["https://example.com"],
    5,
    true,
  ])("should block %j, which isn't a string", (value) => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(isSafeUrl(value as unknown as string)).toBe(false);
    expect(getSafeUrl(value as unknown as string)).toBeUndefined();
    warn.mockRestore();
  });
  it("should not throw for deeply nested data", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const depth = 200_000;
    const value: unknown = JSON.parse(`${"[".repeat(depth)}${"]".repeat(depth)}`);
    expect(getSafeUrl(value as string)).toBeUndefined();
    warn.mockRestore();
  });

  it("should return safe urls unchanged", () => {
    expect(getSafeUrl("https://example.com")).toBe("https://example.com");
    expect(getSafeUrl("/about")).toBe("/about");
    expect(getSafeUrl("?search=test")).toBe("?search=test");
  });
  it("should return undefined for empty values without a warning", () => {
    const warn = vi.spyOn(log, "warn");
    expect(getSafeUrl(undefined)).toBeUndefined();
    expect(getSafeUrl(null)).toBeUndefined();
    expect(getSafeUrl("")).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
  it("should return undefined and warn once for unsafe urls", () => {
    const warn = vi.spyOn(log, "warn");
    expect(getSafeUrl("javascript:alert('warn-once')")).toBeUndefined();
    expect(getSafeUrl("javascript:alert('warn-once')")).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.any(String), "javascript:alert('warn-once')");
  });
});

describe("getSafeUrl with allowedLinkDomains", () => {
  afterEach(() => {
    delete (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains;
  });

  it("should block links to other domains and warn once naming the option", () => {
    const warn = vi.spyOn(log, "warn");
    const url = "https://customer.com@evil.com/warn-once";
    expect(getSafeUrl(url, { allowedLinkDomains: ["customer.com"] })).toBeUndefined();
    expect(getSafeUrl(url, { allowedLinkDomains: ["customer.com"] })).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("allowedLinkDomains"), url);
  });

  it("should keep allowed and relative links", () => {
    expect(
      getSafeUrl("https://app.customer.com/x", { allowedLinkDomains: ["*.customer.com"] }),
    ).toBe("https://app.customer.com/x");
    expect(getSafeUrl("/settings", { allowedLinkDomains: [] })).toBe("/settings");
  });

  it("should still block unsafe urls on allowed domains", () => {
    expect(
      getSafeUrl("javascript:alert(1)//customer.com", { allowedLinkDomains: ["customer.com"] }),
    ).toBeUndefined();
  });

  it("should read the option set by init() or FlowsProvider", () => {
    expect(getSafeUrl("https://evil.com/global")).toBe("https://evil.com/global");
    (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains = [
      "customer.com",
    ];
    expect(getSafeUrl("https://evil.com/global")).toBeUndefined();
    expect(getSafeUrl("https://customer.com/global")).toBe("https://customer.com/global");
    // Options override the global, null turns the check off
    expect(getSafeUrl("https://evil.com/global", { allowedLinkDomains: null })).toBe(
      "https://evil.com/global",
    );
    expect(getSafeUrl("https://customer.com/global", { allowedLinkDomains: ["other.com"] })).toBe(
      undefined,
    );
  });
});
