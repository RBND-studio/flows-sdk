import { describe, expect, it } from "vitest";
import { getRegexCost, isRegexTooSlow, removeLeadingWildcards } from "./regex-cost";

describe("getRegexCost", () => {
  it.each([
    ["^/settings$", { c: 1, d: 0 }],
    ["/settings", { c: 1, d: 1 }],
    ["^/projects/[^/]+/settings$", { c: 2, d: 1 }],
    ["^/users/\\d+/edit/?$", { c: 3, d: 1 }],
    ["^/(en|de|fr)/docs", { c: 3, d: 0 }],
    ["^/docs/.*", { c: 1, d: 0 }],
    ["^/docs/.*$", { c: 1, d: 1 }],
    ["/projects/.*/settings", { c: 1, d: 2 }],
    ["^\\d{4}-\\d{2}$", { c: 7, d: 0 }],
    ["^a{2,5}b", { c: 6, d: 0 }],
    ["^a{2,5}a", { c: 4, d: 0 }],
    ["^(?:ab|cd){3}$", { c: 8, d: 0 }],
    ["^[\\]a]+b", { c: 2, d: 1 }],
    ["^[\\]a]+]", { c: 1, d: 1 }],
    ["^(?<year>\\d{4})/(?<=/)x", { c: 5, d: 0 }],
    ["^(\\d+)/", { c: 1, d: 1 }],
    ["^a|b", { c: 2, d: 1 }],
    ["/projects/.*/settings/.*", { c: 1, d: 2 }],
    ["\\^a", { c: 1, d: 1 }],
    ["^\\x61*a", { c: 1, d: 1 }],
    ["^\\x61*b", { c: 2, d: 1 }],
    ["^\\u0061+a", { c: 1, d: 1 }],
    ["^\\cJ*a", { c: 2, d: 1 }],
    ["^\\0*a", { c: 2, d: 1 }],
    [".*.{999}", { c: 1000, d: 2 }],
    [".*\\w{999,}", { c: 1000, d: 2 }],
    [".*(?=.{999})x", { c: 1000, d: 2 }],
    ["a{0}b", { c: 1, d: 1 }],
  ])("should estimate %j as %j", (pattern, cost) => {
    expect(getRegexCost(pattern)).toEqual(cost);
  });

  it.each([
    "(a+)+",
    "(a*)*b",
    "(a|ab)+",
    "(a?)+",
    "(?:\\w+\\s?)*$",
    "(a)\\1",
    "(?<x>a)\\k<x>",
    "(?i:a+A)",
    "(?s:.)",
    "(?m:^a)",
    "(?-i:a)",
    "(".repeat(100_000) + ")".repeat(100_000),
  ])("should refuse %j", (pattern) => {
    expect(getRegexCost(pattern)).toBeNull();
  });
});

describe("isRegexTooSlow", () => {
  it("should refuse a refused pattern", () => {
    expect(isRegexTooSlow(null, "")).toBe(true);
  });
  it("should refuse a cost that isn't a number", () => {
    expect(isRegexTooSlow({ c: 1, d: Number.NaN }, "")).toBe(true);
  });
  it("should depend on the length of the value", () => {
    const cost = { c: 1, d: 3 };
    expect(isRegexTooSlow(cost, "a".repeat(90))).toBe(false);
    expect(isRegexTooSlow(cost, "a".repeat(110))).toBe(true);
  });
});

describe("removeLeadingWildcards", () => {
  it.each([
    [".*x", "x"],
    [".*?.*x", "x"],
    [".*", ""],
    ["^.*x", "^.*x"],
    ["a.*", "a.*"],
  ])("should turn %j into %j", (pattern, result) => {
    expect(removeLeadingWildcards(pattern)).toBe(result);
  });
});
