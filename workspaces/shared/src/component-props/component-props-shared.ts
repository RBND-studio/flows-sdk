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
  if (actionValue.url !== undefined) {
    // Sanitize after templating, user properties can be part of the URL
    const url = getSafeUrl(template(actionValue.url, userProperties));
    if (url !== undefined) propValue.url = url;
  }

  return propValue;
};

// Lists in component data are short. A key like `items.4294967294` would make an array with
// billions of empty slots, and rendering it would freeze the page.
const MAX_PROPERTY_INDEX = 10_000;

const isHugeIndex = (segment: string): boolean =>
  /^(?:0|[1-9]\d*)$/.test(segment) && Number(segment) > MAX_PROPERTY_INDEX;

/**
 * Sets `value` at the property `key` from Flows, like `items.0.primaryButton`. Keys that aren't
 * strings, or with an index above 10 000, are ignored. The key is split with `toPath`, the way
 * es-toolkit `set` splits it, and `set` ignores `__proto__`, `constructor` and `prototype`.
 */
export const setBlockProperty = (data: object, key: unknown, value: unknown): void => {
  if (typeof key !== "string") {
    log.warn("A property was ignored, its key isn't a string:", key);
    return;
  }
  if (toPath(key).some(isHugeIndex)) {
    log.warn(`Property "${key}" was ignored, its index is too large.`);
    return;
  }
  set(data, key, value);
};
