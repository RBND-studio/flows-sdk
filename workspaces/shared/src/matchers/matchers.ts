import { log } from "../log";
import {
  $contains,
  $endsWith,
  $eq,
  $ne,
  $notContains,
  $notEndsWith,
  $notStartsWith,
  $regex,
  $startsWith,
} from "../primitive-matchers";

export const pathnameMatch = ({
  operator,
  pathname,
  value,
}: {
  operator?: string | null;
  value?: string[];
  pathname?: string;
}): boolean => {
  if (operator === "eq") return $eq(pathname, value);
  if (operator === "ne") return $ne(pathname, value);
  if (operator === "contains") return $contains(pathname, value);
  if (operator === "notContains") return $notContains(pathname, value);
  if (operator === "startsWith") return $startsWith(pathname, value);
  if (operator === "endsWith") return $endsWith(pathname, value);
  if (operator === "notStartsWith") return $notStartsWith(pathname, value);
  if (operator === "notEndsWith") return $notEndsWith(pathname, value);
  if (operator === "regex") return $regex(pathname, value);

  return true;
};

const warnedSelectors = new Set<string>();

/**
 * Returns `false` and warns once for a selector the browser can't parse. Selectors come from Flows,
 * so `querySelector` must not throw where the SDK evaluates them (during React render, in effects or
 * in event listeners of the page).
 */
export const isValidSelector = (selector: string): boolean => {
  try {
    document.createDocumentFragment().querySelector(selector);
    return true;
  } catch {
    if (!warnedSelectors.has(selector)) {
      warnedSelectors.add(selector);
      log.warn("Invalid CSS selector, the condition doesn't match:", selector);
    }
    return false;
  }
};

/**
 * Returns the first element matching `selector`, or `null` when nothing matches or the selector is
 * invalid.
 */
export const querySelectorSafe = <E extends Element = Element>(selector: string): E | null =>
  isValidSelector(selector) ? document.querySelector<E>(selector) : null;

/**
 * Function for checking if an `eventTarget` element is inside any element that matches the `value` selector or is equal.
 */
export const elementContains = ({
  eventTarget,
  value,
}: {
  eventTarget: Element;
  value?: string;
}): boolean => {
  if (!value || !isValidSelector(value)) return false;
  return Array.from(document.querySelectorAll(value)).some((el) => el.contains(eventTarget));
};

export const elementExists = (selector: unknown): boolean => {
  if (typeof selector !== "string") return false;
  if (!selector.trim()) return true;
  return isValidSelector(selector) && Boolean(document.querySelector(selector));
};

/**
 * An invalid selector doesn't match, it doesn't mean the element is missing.
 */
export const elementNotExists = (selector: unknown): boolean => {
  if (typeof selector !== "string") return false;
  if (!selector.trim()) return true;
  return isValidSelector(selector) && !document.querySelector(selector);
};
