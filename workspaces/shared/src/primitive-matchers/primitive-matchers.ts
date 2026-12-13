import { log } from "../log";
import { getRegexCost, isRegexTooSlow, removeLeadingWildcards, type RegexCost } from "./regex-cost";

export type PrimitiveValue = string | number | boolean | null;
/**
 * Data types that can be compared.
 *
 * `Date` can also be supplied in ISO 8601 format to support sending dates in JSON.
 */
export type CompareValue = number | Date | string;

const parseDate = (date: unknown): Date | null => {
  if (date instanceof Date) return date;
  if (typeof date !== "string") return null;
  const parsed = Date.parse(date);
  if (isNaN(parsed)) return null;
  if (new Date(parsed).toISOString() !== date) return null;
  return new Date(parsed);
};

const warnedRegexes = new Set<string>();

const warnRegex = (message: string, pattern: string): void => {
  if (warnedRegexes.has(pattern)) return;
  warnedRegexes.add(pattern);
  log.warn(message, pattern);
};

const compileRegex = (pattern: string, regex: string): RegExp | null => {
  try {
    return new RegExp(pattern);
  } catch {
    warnRegex("Invalid regular expression, the condition doesn't match:", regex);
    return null;
  }
};

const regexCosts = new Map<string, RegexCost | null>();

const getCachedRegexCost = (pattern: string): RegexCost | null => {
  if (!regexCosts.has(pattern)) regexCosts.set(pattern, getRegexCost(pattern));
  return regexCosts.get(pattern) ?? null;
};

/**
 * An invalid pattern never matches, and neither does one that could backtrack long enough on the
 * value to freeze the page (see `getRegexCost`). Patterns come from Flows, they must not throw or
 * block the main thread where the SDK evaluates them (during React render, for example).
 */
export const $regex = (value?: unknown, regex?: string | string[]): boolean => {
  if (!regex) return true;
  if (Array.isArray(regex)) return regex.some((r) => $regex(value, r));
  if (typeof value !== "string") return false;
  const pattern = removeLeadingWildcards(regex);
  const compiled = compileRegex(pattern, regex);
  if (!compiled) return false;
  if (isRegexTooSlow(getCachedRegexCost(pattern), value)) {
    warnRegex("Regular expression could take too long to run, the condition doesn't match:", regex);
    return false;
  }
  return compiled.test(value);
};
export const $eq = (value?: unknown, expected?: PrimitiveValue | PrimitiveValue[]): boolean => {
  if (expected === undefined) return true;
  if (Array.isArray(expected)) return expected.some((v) => $eq(value, v));
  return value === expected;
};
export const $ne = (value?: unknown, expected?: PrimitiveValue | PrimitiveValue[]): boolean => {
  if (expected === undefined) return true;
  if (Array.isArray(expected)) return expected.every((v) => $ne(value, v));
  return value !== expected;
};
export const $gt = (value?: unknown, expected?: CompareValue): boolean => {
  if (!expected) return true;
  if (typeof value === "number" && typeof expected === "number") return value > expected;
  const expectedDate = parseDate(expected);
  const valueDate = parseDate(value);
  if (expectedDate && valueDate) return valueDate > expectedDate;
  if (typeof value === "string" && typeof expected === "string") return value > expected;
  return false;
};
export const $gte = (value?: unknown, expected?: CompareValue): boolean => {
  if (!expected) return true;
  if (typeof value === "number" && typeof expected === "number") return value >= expected;
  const expectedDate = parseDate(expected);
  const valueDate = parseDate(value);
  if (expectedDate && valueDate) return valueDate >= expectedDate;
  if (typeof value === "string" && typeof expected === "string") return value >= expected;
  return false;
};
export const $lt = (value?: unknown, expected?: CompareValue): boolean => {
  if (!expected) return true;
  if (typeof value === "number" && typeof expected === "number") return value < expected;
  const expectedDate = parseDate(expected);
  const valueDate = parseDate(value);
  if (expectedDate && valueDate) return valueDate < expectedDate;
  if (typeof value === "string" && typeof expected === "string") return value < expected;
  return false;
};
export const $lte = (value?: unknown, expected?: CompareValue): boolean => {
  if (!expected) return true;
  if (typeof value === "number" && typeof expected === "number") return value <= expected;
  const expectedDate = parseDate(expected);
  const valueDate = parseDate(value);
  if (expectedDate && valueDate) return valueDate <= expectedDate;
  if (typeof value === "string" && typeof expected === "string") return value <= expected;
  return false;
};
export const $contains = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.some((v) => $contains(value, v));
  if (typeof value !== "string") return false;
  return value.includes(expected);
};
export const $notContains = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.every((v) => $notContains(value, v));
  if (typeof value !== "string") return false;
  return !value.includes(expected);
};
export const $startsWith = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.some((v) => $startsWith(value, v));
  if (typeof value !== "string") return false;
  return value.startsWith(expected);
};
export const $endsWith = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.some((v) => $endsWith(value, v));
  if (typeof value !== "string") return false;
  return value.endsWith(expected);
};
export const $notStartsWith = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.every((v) => $notStartsWith(value, v));
  if (typeof value !== "string") return false;
  return !value.startsWith(expected);
};
export const $notEndsWith = (value?: unknown, expected?: string | string[]): boolean => {
  if (!expected) return true;
  if (Array.isArray(expected)) return expected.every((v) => $notEndsWith(value, v));
  if (typeof value !== "string") return false;
  return !value.endsWith(expected);
};
