import { describe, expect, it, vi } from "vitest";
import { log } from "../log";
import * as matchers from "./primitive-matchers";

describe("$regex", () => {
  it("should return true if regex is undefined", () => {
    expect(matchers.$regex("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$regex(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$regex(123, "foo")).toBe(false);
  });
  it("should return false if value does not match regex", () => {
    expect(matchers.$regex("bar", "foo")).toBe(false);
    expect(matchers.$regex("bar foo", "^foo")).toBe(false);
  });
  it("should return true if value matches regex", () => {
    expect(matchers.$regex("foo", "foo")).toBe(true);
    expect(matchers.$regex("foo bar", "^foo")).toBe(true);
  });
  it("should return true if one value in array of strings matches", () => {
    expect(matchers.$regex("foo", ["bar", "^foo"])).toBe(true);
  });
  it("should return false if none of the strings in the array match the regex", () => {
    expect(matchers.$regex("foo", ["bar", "^baz"])).toBe(false);
  });
  it("should return false and warn once for an invalid regex", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(() => matchers.$regex("/settings", "(")).not.toThrow();
    expect(matchers.$regex("/settings", "(")).toBe(false);
    expect(matchers.$regex("/settings", "[a-")).toBe(false);
    expect(matchers.$regex("/settings", ["(", "^/set"])).toBe(true);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  // Each of these matches its value, but backtracks catastrophically on a value that almost matches
  it.each([
    ["/aaaa", "(a+)+$"],
    ["/abab", "(a|ab)+$"],
    ["/user list", "(\\w+\\s?)*$"],
    ["/aa", "(a)\\1"],
    ["/aa", "(?<x>a)\\k<x>"],
    ["a".repeat(30), "(a|a)".repeat(30)],
    ["a".repeat(30), "a?".repeat(30) + "a".repeat(30)],
    ["/react.html", "/" + ".*".repeat(6) + "l"],
    ["/react.html", "\\S*".repeat(6) + "l"],
    ["a".repeat(20) + "!", "\\x61*a".repeat(6) + "!"],
    ["a".repeat(20) + "!", "\\u0061*a".repeat(6) + "!"],
    // Each attempt of a large fixed count scans that many characters
    ["a".repeat(100), "a.*.{999}"],
    ["a".repeat(100), "a.*\\w{999,}"],
    // The estimate of the repeated group overflows, then `{0}` multiplies it by zero
    [
      "a".repeat(15),
      `(?:(?:(?:.*){1${"0".repeat(300)}}){1${"0".repeat(300)}}){0}${".*".repeat(12)}!`,
    ],
    // A modifier changes what the characters match, like `A` matching `a`
    ["/" + "a".repeat(40), `(?i:${"a+A".repeat(4)})!`],
  ])("should return false and warn for %j with the slow regex %j", (value, regex) => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(matchers.$regex(value, regex)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("should refuse a regex only for values long enough to make it slow", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const regex = "/projects/.*/settings/.*/edit";
    expect(matchers.$regex("/projects/1/settings/2/edit", regex)).toBe(true);
    expect(matchers.$regex(`/projects/${"a".repeat(300)}/settings/2/edit`, regex)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it.each([
    ["/projects/42/settings", "^/projects/[^/]+/settings$"],
    ["/projects/42/settings", "/projects/.*/settings"],
    ["/de/docs/intro", "^/(en|de)/docs/.*"],
    ["/users/12/edit/", "/users/\\d+/edit/?$"],
    ["/app/team/acme-1/billing", "^/app/(?:org|team)/[a-z0-9-]+/billing"],
    ["/files/report.pdf", "\\.pdf$"],
    ["/2024/05", "^/\\d{4}/\\d{2}$"],
    ["/items/{id}", "{id}"],
    ["/a/b/c", "^(?:/[a-z])(?:/[a-z])(?:/[a-z])$"],
    [`/docs/${"a".repeat(5000)}`, "^/docs/.*"],
    [`/org/1/project/2/settings/${"a".repeat(5000)}`, "^/org/[^/]+/project/[^/]+/settings/.*$"],
    // A leading `.*` doesn't change whether an unanchored pattern matches
    [`/projects/42/settings?${"utm_source=newsletter&".repeat(6)}`, ".*/projects/.*/settings.*"],
    [`/settings?tab=billing&${"utm=x&".repeat(20)}`, ".*\\?.*tab=billing.*"],
  ])("should still match %j with the regex %j", (value, regex) => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(matchers.$regex(value, regex)).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("$eq", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$eq("undefined", undefined)).toBe(true);
    expect(matchers.$eq(undefined, undefined)).toBe(true);
  });
  it("should return false if value is not equal to expected", () => {
    expect(matchers.$eq("bar", "foo")).toBe(false);
    expect(matchers.$eq(undefined, "foo")).toBe(false);
    expect(matchers.$eq(1, "1")).toBe(false);
    expect(matchers.$eq(true, "true")).toBe(false);
    expect(matchers.$eq(null, "null")).toBe(false);
    expect(matchers.$eq("foo", null)).toBe(false);
  });
  it("should return true if value is equal to expected", () => {
    expect(matchers.$eq("foo", "foo")).toBe(true);
    expect(matchers.$eq(1, 1)).toBe(true);
    expect(matchers.$eq(false, false)).toBe(true);
    expect(matchers.$eq(null, null)).toBe(true);
  });
  it("should return true if value matches any of the expected values", () => {
    expect(matchers.$eq("foo", ["bar", "foo"])).toBe(true);
    expect(matchers.$eq("foo", ["bar", "baz"])).toBe(false);
  });
});

describe("$ne", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$ne("undefined", undefined)).toBe(true);
    expect(matchers.$ne(undefined, undefined)).toBe(true);
  });
  it("should return true if value is not equal to expected", () => {
    expect(matchers.$ne("bar", "foo")).toBe(true);
    expect(matchers.$ne(undefined, "foo")).toBe(true);
    expect(matchers.$ne(undefined, "undefined")).toBe(true);
    expect(matchers.$ne(1, "1")).toBe(true);
    expect(matchers.$ne(true, "true")).toBe(true);
    expect(matchers.$ne(null, "null")).toBe(true);
    expect(matchers.$ne("foo", null)).toBe(true);
  });
  it("should return false if value is equal to expected", () => {
    expect(matchers.$ne("foo", "foo")).toBe(false);
    expect(matchers.$ne(1, 1)).toBe(false);
    expect(matchers.$ne(false, false)).toBe(false);
    expect(matchers.$ne(null, null)).toBe(false);
  });
  it("should return true only if value matches none of the expected values", () => {
    expect(matchers.$ne("foo", ["bar", "foo"])).toBe(false);
    expect(matchers.$ne("foo", ["bar", "baz"])).toBe(true);
  });
});

describe("$gt", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$gt("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$gt(undefined, "foo")).toBe(false);
    expect(matchers.$gt(undefined, 1)).toBe(false);
    expect(matchers.$gt(undefined, new Date())).toBe(false);
  });
  it("should return false if value is not a number, string or date", () => {
    expect(matchers.$gt(true, 1)).toBe(false);
    expect(matchers.$gt(null, 1)).toBe(false);
    expect(matchers.$gt("foo", 1)).toBe(false);
  });
  it("should return false if value is not greater than expected", () => {
    expect(matchers.$gt(1, 1)).toBe(false);
    expect(matchers.$gt(1, 2)).toBe(false);
    expect(matchers.$gt("foo", "foo")).toBe(false);
    expect(matchers.$gt("foo", "foobar")).toBe(false);
    expect(matchers.$gt(new Date("2020-01-01"), new Date("2020-01-01"))).toBe(false);
    expect(matchers.$gt(new Date("2020-01-01"), new Date("2020-01-02"))).toBe(false);
  });
  it("should return false when comparing date with date string not in ISO 8601 format", () => {
    expect(matchers.$gt(new Date("2020-01-02"), "2020-01-01")).toBe(false);
  });
  it("should return true if value is greater than expected", () => {
    expect(matchers.$gt(2, 1)).toBe(true);
    expect(matchers.$gt("foobar", "foo")).toBe(true);
    expect(matchers.$gt(new Date("2020-01-02"), new Date("2020-01-01"))).toBe(true);
    expect(matchers.$gt(new Date("2020-01-02"), "2020-01-01T00:00:00.000Z")).toBe(true);
  });
});

describe("$gte", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$gte("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$gte(undefined, "foo")).toBe(false);
    expect(matchers.$gte(undefined, 1)).toBe(false);
    expect(matchers.$gte(undefined, new Date())).toBe(false);
  });
  it("should return false if value is not a number, string or date", () => {
    expect(matchers.$gte(true, 1)).toBe(false);
    expect(matchers.$gte(null, 1)).toBe(false);
    expect(matchers.$gte("foo", 1)).toBe(false);
  });
  it("should return false if value is not greater than or equal to expected", () => {
    expect(matchers.$gte(1, 2)).toBe(false);
    expect(matchers.$gte("foo", "foobar")).toBe(false);
    expect(matchers.$gte(new Date("2020-01-01"), new Date("2020-01-02"))).toBe(false);
  });
  it("should return false when comparing date with date string not in ISO 8601 format", () => {
    expect(matchers.$gte(new Date("2020-01-01"), "2020-01-01")).toBe(false);
  });
  it("should return true if value is greater than or equal to expected", () => {
    expect(matchers.$gte(1, 1)).toBe(true);
    expect(matchers.$gte(2, 1)).toBe(true);
    expect(matchers.$gte("foo", "foo")).toBe(true);
    expect(matchers.$gte("foobar", "foo")).toBe(true);
    expect(matchers.$gte(new Date("2020-01-01"), new Date("2020-01-01"))).toBe(true);
    expect(matchers.$gte(new Date("2020-01-02"), new Date("2020-01-01"))).toBe(true);
    expect(matchers.$gte(new Date("2020-01-01"), "2020-01-01T00:00:00.000Z")).toBe(true);
    expect(matchers.$gte("2020-01-01T00:00:00.000Z", new Date("2020-01-01"))).toBe(true);
  });
});

describe("$lt", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$lt("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$lt(undefined, "foo")).toBe(false);
    expect(matchers.$lt(undefined, 1)).toBe(false);
    expect(matchers.$lt(undefined, new Date())).toBe(false);
  });
  it("should return false if value is not a number, string or date", () => {
    expect(matchers.$lt(true, 1)).toBe(false);
    expect(matchers.$lt(null, 1)).toBe(false);
    expect(matchers.$lt("foo", 1)).toBe(false);
  });
  it("should return false if value is not less than expected", () => {
    expect(matchers.$lt(1, 1)).toBe(false);
    expect(matchers.$lt(2, 1)).toBe(false);
    expect(matchers.$lt("foo", "foo")).toBe(false);
    expect(matchers.$lt("foobar", "foo")).toBe(false);
    expect(matchers.$lt(new Date("2020-01-01"), new Date("2020-01-01"))).toBe(false);
    expect(matchers.$lt(new Date("2020-01-02"), new Date("2020-01-01"))).toBe(false);
  });

  it("should return false when comparing date with date string not in ISO 8601 format", () => {
    expect(matchers.$lt(new Date("2020-01-01"), "2020-01-02")).toBe(false);
  });
  it("should return true if value is less than expected", () => {
    expect(matchers.$lt(1, 2)).toBe(true);
    expect(matchers.$lt("foo", "foobar")).toBe(true);
    expect(matchers.$lt(new Date("2020-01-01"), new Date("2020-01-02"))).toBe(true);
    expect(matchers.$lt(new Date("2020-01-01"), "2020-01-02T00:00:00.000Z")).toBe(true);
    expect(matchers.$lt("2020-01-01T00:00:00.000Z", new Date("2020-01-02"))).toBe(true);
  });
});

describe("$lte", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$lte("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$lte(undefined, "foo")).toBe(false);
    expect(matchers.$lte(undefined, 1)).toBe(false);
    expect(matchers.$lte(undefined, new Date())).toBe(false);
  });
  it("should return false if value is not a number, string or date", () => {
    expect(matchers.$lte(true, 1)).toBe(false);
    expect(matchers.$lte(null, 1)).toBe(false);
    expect(matchers.$lte("foo", 1)).toBe(false);
  });
  it("should return false if value is not less than or equal to expected", () => {
    expect(matchers.$lte(2, 1)).toBe(false);
    expect(matchers.$lte("foobar", "foo")).toBe(false);
    expect(matchers.$lte(new Date("2020-01-02"), new Date("2020-01-01"))).toBe(false);
  });
  it("should return false when comparing date with date string not in ISO 8601 format", () => {
    expect(matchers.$lte(new Date("2020-01-01"), "2020-01-01")).toBe(false);
  });
  it("should return true if value is less than or equal to expected", () => {
    expect(matchers.$lte(1, 1)).toBe(true);
    expect(matchers.$lte(1, 2)).toBe(true);
    expect(matchers.$lte("foo", "foo")).toBe(true);
    expect(matchers.$lte("foo", "foobar")).toBe(true);
    expect(matchers.$lte(new Date("2020-01-01"), new Date("2020-01-01"))).toBe(true);
    expect(matchers.$lte(new Date("2020-01-01"), new Date("2020-01-02"))).toBe(true);
    expect(matchers.$lte(new Date("2020-01-01"), "2020-01-01T00:00:00.000Z")).toBe(true);
    expect(matchers.$lte("2020-01-01T00:00:00.000Z", new Date("2020-01-01"))).toBe(true);
  });
});

describe("$contains", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$contains("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$contains(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$contains(123, "foo")).toBe(false);
  });
  it("should return false if value does not contain expected", () => {
    expect(matchers.$contains("bar", "foo")).toBe(false);
    expect(matchers.$contains("bar foo", "barr")).toBe(false);
  });
  it("should return true if value contains expected", () => {
    expect(matchers.$contains("foo", "foo")).toBe(true);
    expect(matchers.$contains("bar foo bar", "foo")).toBe(true);
  });
  it("should return true if value matches any of the expected values", () => {
    expect(matchers.$contains("foo bar", ["baz", "foo"])).toBe(true);
    expect(matchers.$contains("foo bar", ["baz", "qux"])).toBe(false);
  });
});

describe("$notContains", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$notContains("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$notContains(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$notContains(123, "foo")).toBe(false);
  });
  it("should return false if value contains expected", () => {
    expect(matchers.$notContains("foo", "foo")).toBe(false);
    expect(matchers.$notContains("bar foo bar", "foo")).toBe(false);
  });
  it("should return true if value does not contain expected", () => {
    expect(matchers.$notContains("bar", "foo")).toBe(true);
    expect(matchers.$notContains("bar foo", "barr")).toBe(true);
  });
  it("should return true only if value matches none of the expected values", () => {
    expect(matchers.$notContains("foo bar", ["baz", "foo"])).toBe(false);
    expect(matchers.$notContains("foo bar", ["baz", "qux"])).toBe(true);
  });
});

describe("$startsWith", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$startsWith("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$startsWith(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$startsWith(123, "foo")).toBe(false);
  });
  it("should return false if value does not start with expected", () => {
    expect(matchers.$startsWith("bar", "foo")).toBe(false);
    expect(matchers.$startsWith("bar foo", "barr")).toBe(false);
  });
  it("should return true if value starts with expected", () => {
    expect(matchers.$startsWith("foo", "foo")).toBe(true);
    expect(matchers.$startsWith("foo bar", "foo")).toBe(true);
  });
  it("should return true if value matches any of the expected values", () => {
    expect(matchers.$startsWith("foo bar", ["baz", "foo"])).toBe(true);
    expect(matchers.$startsWith("foo bar", ["baz", "bar"])).toBe(false);
  });
});

describe("$endsWith", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$endsWith("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$endsWith(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$endsWith(123, "foo")).toBe(false);
  });
  it("should return false if value does not end with expected", () => {
    expect(matchers.$endsWith("bar", "foo")).toBe(false);
    expect(matchers.$endsWith("bar foo", "barr")).toBe(false);
  });
  it("should return true if value ends with expected", () => {
    expect(matchers.$endsWith("foo", "foo")).toBe(true);
    expect(matchers.$endsWith("bar foo", "foo")).toBe(true);
  });
  it("should return true if value matches any of the expected values", () => {
    expect(matchers.$endsWith("foo bar", ["baz", "bar"])).toBe(true);
    expect(matchers.$endsWith("foo bar", ["baz", "foo"])).toBe(false);
  });
});

describe("$notStartsWith", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$notStartsWith("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$notStartsWith(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$notStartsWith(123, "foo")).toBe(false);
  });
  it("should return true if value does not start with expected", () => {
    expect(matchers.$notStartsWith("bar", "foo")).toBe(true);
    expect(matchers.$notStartsWith("bar foo", "barr")).toBe(true);
  });
  it("should return false if value starts with expected", () => {
    expect(matchers.$notStartsWith("foo", "foo")).toBe(false);
    expect(matchers.$notStartsWith("foo bar", "foo")).toBe(false);
  });
  it("should return true only if value matches none of the expected values", () => {
    expect(matchers.$notStartsWith("foo bar", ["baz", "foo"])).toBe(false);
    expect(matchers.$notStartsWith("foo bar", ["baz", "bar"])).toBe(true);
  });
});

describe("$notEndsWith", () => {
  it("should return true if expected is undefined", () => {
    expect(matchers.$notEndsWith("foo")).toBe(true);
  });
  it("should return false if value is undefined", () => {
    expect(matchers.$notEndsWith(undefined, "foo")).toBe(false);
  });
  it("should return false if value is not a string", () => {
    expect(matchers.$notEndsWith(123, "foo")).toBe(false);
  });
  it("should return true if value does not end with expected", () => {
    expect(matchers.$notEndsWith("bar", "foo")).toBe(true);
    expect(matchers.$notEndsWith("bar foo", "barr")).toBe(true);
  });
  it("should return false if value ends with expected", () => {
    expect(matchers.$notEndsWith("foo", "foo")).toBe(false);
    expect(matchers.$notEndsWith("bar foo", "foo")).toBe(false);
  });
  it("should return true only if value matches none of the expected values", () => {
    expect(matchers.$notEndsWith("foo bar", ["baz", "bar"])).toBe(false);
    expect(matchers.$notEndsWith("foo bar", ["baz", "foo"])).toBe(true);
  });
});
