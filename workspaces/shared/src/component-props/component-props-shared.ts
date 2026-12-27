import { set, toPath } from "es-toolkit/compat";
import { log } from "../log";
import { template } from "../template";
import type { Action, PropertyMeta, UserProperties } from "../types";
import { getSafeUrl } from "../url";

export const createActionBase = ({
  propMeta,
  userProperties,
}: {
  propMeta: PropertyMeta & { type: "action" };
  userProperties: UserProperties;
}): Action => {
  const actionValue = propMeta.value;

  const propValue: Action = {
    label: template(actionValue.label, userProperties),
    openInNew: actionValue.openInNew,
  };
  if (typeof actionValue.url === "string") {
    // Sanitize after templating, user properties can be part of the URL
    const url = getSafeUrl(template(actionValue.url, userProperties));
    if (url !== undefined) propValue.url = url;
  }

  return propValue;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isIndex = (segment: string): boolean => /^(?:0|[1-9]\d*)$/.test(segment);

// Lists in component data are short. A key like `items.4294967294` would make an array with
// billions of empty slots, and rendering it would freeze the page.
const MAX_PROPERTY_INDEX = 10_000;

const isHugeIndex = (segment: string): boolean =>
  isIndex(segment) && Number(segment) > MAX_PROPERTY_INDEX;

/**
 * Whether es-toolkit `set` stays inside the data. It also walks through inherited members and
 * functions: `hasOwnProperty.call` would replace `call` for the whole page. Lists only have indexes.
 */
const staysInData = (data: object, path: string[]): boolean => {
  let target: unknown = data;
  return path.every((segment, position) => {
    if (typeof target === "function") return false;
    // `set` creates the missing objects and lists
    if (!isObject(target)) target = isIndex(segment) ? [] : {};
    const parent = target as Record<string, unknown>;
    if (Array.isArray(parent) && !isIndex(segment)) return false;

    const isOwn = Object.prototype.hasOwnProperty.call(parent, segment);
    const isLast = position === path.length - 1;
    if (!isOwn && !isLast && segment in parent) return false;
    target = isOwn ? parent[segment] : undefined;
    return true;
  });
};

/**
 * Sets `value` at the property `key` from Flows, like `items.0.primaryButton`. Keys that aren't
 * strings, have an index above 10 000, lead out of the data or to `__flows` are ignored. The key is
 * split with `toPath`, the way es-toolkit `set` splits it, and `set` ignores `__proto__`,
 * `constructor` and `prototype`.
 */
export const setBlockProperty = (data: object, key: unknown, value: unknown): void => {
  if (typeof key !== "string") {
    log.warn("A property was ignored, its key isn't a string:", key);
    return;
  }
  const path = toPath(key);
  if (path.some(isHugeIndex)) {
    log.warn(`Property "${key}" was ignored, its index is too large.`);
    return;
  }
  if (path.includes("__flows") || !staysInData(data, path)) {
    log.warn(`Property "${key}" was ignored, it can't be set in the component data.`);
    return;
  }
  set(data, key, value);
};

// Component data has about 5 levels, and each nested block adds up to 3. Deeper data is left out, it
// could overflow the stack.
const MAX_DATA_DEPTH = 20;

const checkValue = (value: unknown, isAction: boolean, depth: number): unknown => {
  if (!isObject(value)) return value;
  if (depth > MAX_DATA_DEPTH) return undefined;

  let checked = value;
  const setChecked = (key: string, newValue: unknown): void => {
    // A copy, the value can be an object from the API
    if (checked === value) checked = Array.isArray(value) ? Object.assign([], value) : { ...value };
    checked[key] = newValue;
  };

  // `for...in` skips the empty slots of lists, and visits what a list item inherits when block data
  // has a `__proto__` key
  for (const key in value) {
    const child = value[key];
    const checkedChild = checkValue(child, !Array.isArray(value), depth + 1);
    if (checkedChild !== child) setChecked(key, checkedChild);
  }

  if (isAction && value.url !== undefined) {
    const url = typeof value.url === "string" ? getSafeUrl(value.url) : undefined;
    if (url !== value.url) setChecked("url", url);
  }
  return checked;
};

/**
 * Returns the props with the `url` of every action checked. Block data can hold an action without
 * `propertyMeta`, so its `url` didn't go through `createActionBase`. Every object counts as an action,
 * except the props themselves and list items: their `url` is a text property.
 */
export const checkActionUrls = <T extends object>(props: T): T => checkValue(props, false, 0) as T;
