import { afterEach, describe, expect, it } from "vitest";
import { getPageAddress } from "./pathname";

describe("getPageAddress", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it.each([
    ["/", "/"],
    ["/settings", "/settings"],
    ["/settings/", "/settings/"],
    ["/settings?tab=1", "/settings"],
    ["/settings#billing", "/settings"],
    ["/settings?tab=1#billing", "/settings"],
    ["/settings#billing?tab=1", "/settings"],
    ["/settings?next=/users?tab=1", "/settings"],
    ["/settings?", "/settings"],
    ["/settings#", "/settings"],
    ["/#/settings?tab=1", "/"],
    ["/app/?tab=1#/settings?tab=2", "/app/"],
    ["/what%3F/c%23", "/what%3F/c%23"],
  ])("should turn %j into %j", (path, expected) => {
    window.history.replaceState(null, "", path);
    expect(window.location.href).toBe(`${window.location.origin}${path}`);
    expect(getPageAddress()).toBe(`${window.location.origin}${expected}`);
  });
});
