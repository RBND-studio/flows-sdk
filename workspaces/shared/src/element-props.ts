import { log } from "./log";

interface ReactiveElementConstructor {
  // Lit's map of declared reactive properties, `state` marks `@state()` ones
  elementProperties?: Map<PropertyKey, { state?: boolean } | undefined>;
}

// Setters of the browser's element classes that parse HTML or CSS, or put the element in reach of
// the page's selectors and global names. Other built-in setters like `title` stay allowed: TypeScript
// with `useDefineForClassFields: false` (common with Lit) compiles a `title = ""` field to a call
// of the built-in setter, and components rely on reading the value back.
const unsafeBuiltInProperties = new Set([
  "innerHTML",
  "outerHTML",
  "style",
  "className",
  "classList",
  "id",
]);

// Lit's own fields on the element. Its private ones start with `__` in development builds and `_$`
// in production builds, and its first update assigns `__instanceProperties` to the element without
// this check.
const litProperties = new Set([
  "renderRoot",
  "renderOptions",
  "hasUpdated",
  "isUpdatePending",
  "enableUpdating",
]);

const isLitProperty = (key: string): boolean =>
  litProperties.has(key) || key.startsWith("_$") || (key.startsWith("__") && key !== "__flows");

const findPropertyOwner = (element: Element, key: string): object | null => {
  let target: object | null = element;
  while (target) {
    if (Object.prototype.hasOwnProperty.call(target, key)) return target;
    target = Object.getPrototypeOf(target) as object | null;
  }
  return null;
};

const isBuiltInPrototype = (target: object): boolean =>
  target === HTMLElement.prototype ||
  Object.prototype.isPrototypeOf.call(target, HTMLElement.prototype);

/**
 * Whether block data may be assigned to `key` on a component's element.
 *
 * Block property keys are chosen by whoever edits components in Flows. Setting `innerHTML`,
 * `outerHTML`, `style`, `className`, `classList` or `id` on the element would let them write HTML
 * or CSS into the page, so those keys are only set when the component defines the property itself
 * (an accessor, a Lit `@property()` or a field defined on the instance). Getters without a setter,
 * like `dataset` or Lit's `updateComplete`, throw when assigned and are never set. Neither are
 * methods of the component or of the browser's element classes, like `render` or `remove`, which
 * Lit calls, Lit `@state()` properties and Lit's own fields like `renderRoot`, which are internal
 * to the component, or `constructor`, which Lit reads the component's properties from. Keys that
 * start with `__` or `_$`, except `__flows`, are never set.
 */
export const isAssignableElementProperty = (element: Element, key: string): boolean => {
  if (key === "constructor" || isLitProperty(key)) return false;
  const { elementProperties } = element.constructor as ReactiveElementConstructor;
  if (elementProperties?.get(key)?.state) return false;

  const owner = findPropertyOwner(element, key);
  if (owner === null) return true;
  // Members of Object.prototype, from any realm, like `__proto__`
  if (Object.getPrototypeOf(owner) === null) return false;
  if (isBuiltInPrototype(owner) && unsafeBuiltInProperties.has(key)) return false;

  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (descriptor?.set !== undefined) return true;
  if (descriptor?.writable !== true) return false;
  return owner === element || typeof descriptor.value !== "function";
};

const warnedRejectedProperties = new Set<string>();

/**
 * Assigns `value` to `key` on a component's element. A setter can still reject a value, like
 * `contentEditable` for anything but its keywords, and then only that property is skipped, with a
 * warning once.
 */
export const setElementProperty = (element: Element, key: string, value: unknown): void => {
  try {
    (element as unknown as Record<string, unknown>)[key] = value;
  } catch (error) {
    const tagName = element.tagName.toLowerCase();
    const warningKey = `${tagName}.${key}`;
    if (warnedRejectedProperties.has(warningKey)) return;
    warnedRejectedProperties.add(warningKey);
    log.warn(
      `Property "${key}" wasn't set on <${tagName}>, the element rejected its value:`,
      error,
    );
  }
};

const warnedProperties = new Set<string>();

/**
 * Returns the props that {@link isAssignableElementProperty} allows on `element`, and warns once
 * about each one left out.
 */
export const getAssignableElementProps = (
  element: Element,
  props: Record<string, unknown> | undefined,
): Record<string, unknown> => {
  // No prototype, so a `__proto__` key can't swap it for one with unfiltered keys
  const result = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of Object.entries(props ?? {})) {
    if (isAssignableElementProperty(element, key)) {
      result[key] = value;
      continue;
    }

    const tagName = element.tagName.toLowerCase();
    const warningKey = `${tagName}.${key}`;
    if (warnedProperties.has(warningKey)) continue;
    warnedProperties.add(warningKey);
    log.warn(
      `Property "${key}" wasn't set on <${tagName}>: block properties can't set the element's HTML, styles, id, read-only properties or the component's internal state. Rename the property in Flows, or define it in your component.`,
    );
  }
  return result;
};

// React reads `key` and `ref` from props itself (a string `ref` throws in React 17 and 18), and a
// component that passes its props to an element would render `dangerouslySetInnerHTML` as HTML
const REACT_RESERVED_PROPS = ["key", "ref", "dangerouslySetInnerHTML"];

const warnedReactProps = new Set<string>();

/**
 * Returns `props` without the properties React reserves: `key`, `ref` and `dangerouslySetInnerHTML`.
 * Block property keys are chosen by whoever edits components in Flows, so they can't be used to pass
 * these to React. Warns once about each one left out.
 */
export const omitReactReservedProps = <T extends object>(props: T): T => {
  if (!REACT_RESERVED_PROPS.some((key) => Object.prototype.hasOwnProperty.call(props, key)))
    return props;

  const result = { ...props } as Record<string, unknown>;
  for (const key of REACT_RESERVED_PROPS) {
    if (!Object.prototype.hasOwnProperty.call(result, key)) continue;
    delete result[key];
    if (warnedReactProps.has(key)) continue;
    warnedReactProps.add(key);
    log.warn(
      `Property "${key}" wasn't passed to the component: React reserves it. Rename the property in Flows.`,
    );
  }
  return result as T;
};
