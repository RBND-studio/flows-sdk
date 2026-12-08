import { describe, expect, it, vi } from "vitest";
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
    "tel:+123456789",
    "ftp://example.com",
    "//example.com",
    "//example.com/path",
    "\\\\example.com",
    "/\\example.com",
    "\\/example.com",
    "/\t/example.com",
    " //example.com",
  ])("should block %j", (value) => {
    expect(isSafeUrl(value)).toBe(false);
  });
});

describe("getSafeUrl", () => {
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
