import type { Config, DOMPurify, UponSanitizeAttributeHookEvent } from "dompurify";
import { log } from "./log";
import { isSafeUrl, SAFE_IMAGE_URL_PROTOCOLS } from "./url";

/**
 * Allowed HTML tags, each with the attributes allowed on it. Attributes listed under `"*"` are
 * allowed on every allowed tag.
 *
 * @example
 * ```ts
 * { p: [], strong: [], a: ["href", "target", "rel"], "*": ["class"] }
 * ```
 */
export type HtmlAllowlistRules = Record<string, readonly string[]>;

/**
 * - `strict`: text formatting and links: `p`, `br`, `strong`, `b`, `em`, `i`, `u`, `s`, `code`, `ul`,
 *   `ol`, `li` and `a[href, target, rel]`.
 * - `default`: `strict` plus `div` and `img[src, alt, width, height]`.
 * - `relaxed`: `default` plus `span`, headings `h1` to `h6` and the `class` attribute on every tag.
 */
export type HtmlAllowlistPreset = "strict" | "default" | "relaxed";

/**
 * HTML allowed in content from Flows: a preset name or your own rules.
 */
export type HtmlAllowlist = HtmlAllowlistPreset | HtmlAllowlistRules;

const STRICT_RULES: HtmlAllowlistRules = {
  p: [],
  br: [],
  strong: [],
  b: [],
  em: [],
  i: [],
  u: [],
  s: [],
  code: [],
  ul: [],
  ol: [],
  li: [],
  a: ["href", "target", "rel"],
};
const DEFAULT_RULES: HtmlAllowlistRules = {
  ...STRICT_RULES,
  div: [],
  img: ["src", "alt", "width", "height"],
};
const RELAXED_RULES: HtmlAllowlistRules = {
  ...DEFAULT_RULES,
  span: [],
  h1: [],
  h2: [],
  h3: [],
  h4: [],
  h5: [],
  h6: [],
  "*": ["class"],
};

export const HTML_ALLOWLIST_PRESETS: Readonly<Record<HtmlAllowlistPreset, HtmlAllowlistRules>> = {
  strict: STRICT_RULES,
  default: DEFAULT_RULES,
  relaxed: RELAXED_RULES,
};

/**
 * Tags that are always removed, whatever the allowlist says: scripts, embedded documents, form
 * controls, styles and elements that change the page (`base`, `meta`, `link`).
 * Keep in sync with the Flows backend.
 */
export const HTML_FORBIDDEN_TAGS: readonly string[] = [
  "script",
  "noscript",
  "template",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "select",
  "option",
  "optgroup",
  "datalist",
  "textarea",
  "style",
  "link",
  "meta",
  "base",
  "svg",
  "math",
];

/**
 * Attributes that are always removed, whatever the allowlist says, together with every `on*` event
 * handler. Keep in sync with the Flows backend.
 */
export const HTML_FORBIDDEN_ATTRIBUTES: readonly string[] = [
  "style",
  "srcset",
  "srcdoc",
  "action",
  "formaction",
  "xlink:href",
  "http-equiv",
  "is",
];

const isForbiddenAttribute = (name: string): boolean =>
  name.startsWith("on") || HTML_FORBIDDEN_ATTRIBUTES.includes(name);

/**
 * Allows `http:`, `https:`, `mailto:` and relative URLs (path, query, hash), the same as `isSafeUrl`.
 * Blocks protocol relative URLs like `//example.com`. DOMPurify removes whitespace and control
 * characters from the value before testing it, and tests every attribute that can hold a URL.
 */
export const HTML_ALLOWED_URI_REGEXP =
  /^(?:(?:https?|mailto):|[^a-z\\/]|\/(?![/\\])|[a-z][a-z\d+.-]*(?:[^a-z\d+.:-]|$))/i;

interface ResolvedAllowlist {
  /** Allowed attributes per tag, `"*"` for every tag */
  rules: Map<string, Set<string>>;
  config: Config;
}

const warnedMessages = new Set<string>();
const warnOnce = (message: string): void => {
  if (warnedMessages.has(message)) return;
  warnedMessages.add(message);
  log.warn(message);
};

const resolveRules = (allowlist: HtmlAllowlist | undefined): HtmlAllowlistRules => {
  if (allowlist === undefined) return DEFAULT_RULES;
  if (typeof allowlist === "string") {
    if (Object.prototype.hasOwnProperty.call(HTML_ALLOWLIST_PRESETS, allowlist))
      return HTML_ALLOWLIST_PRESETS[allowlist];
    warnOnce(`Unknown htmlAllowlist preset "${String(allowlist)}", using "default".`);
    return DEFAULT_RULES;
  }
  if (typeof allowlist === "object" && allowlist !== null) return allowlist;
  warnOnce(`Invalid htmlAllowlist, using "default".`);
  return DEFAULT_RULES;
};

/**
 * Resolves the allowlist to the DOMPurify config. Tags and attributes from the hard floor
 * (`HTML_FORBIDDEN_TAGS`, `HTML_FORBIDDEN_ATTRIBUTES`, `on*`) are dropped with a warning.
 */
export const resolveHtmlAllowlist = (allowlist: HtmlAllowlist | undefined): ResolvedAllowlist => {
  const rules = new Map<string, Set<string>>();
  const allAttributes = new Set<string>();

  for (const [tagKey, attributes] of Object.entries(resolveRules(allowlist))) {
    const tag = tagKey.toLowerCase();
    if (HTML_FORBIDDEN_TAGS.includes(tag)) {
      warnOnce(`htmlAllowlist: <${tag}> is never allowed in content from Flows and was ignored.`);
      continue;
    }
    const allowedAttributes = new Set<string>();
    for (const attributeKey of Array.isArray(attributes) ? attributes : []) {
      const attribute = String(attributeKey).toLowerCase();
      if (isForbiddenAttribute(attribute)) {
        warnOnce(
          `htmlAllowlist: the "${attribute}" attribute is never allowed in content from Flows and was ignored.`,
        );
        continue;
      }
      allowedAttributes.add(attribute);
      allAttributes.add(attribute);
    }
    rules.set(tag, allowedAttributes);
  }

  const allowedTags = [...rules.keys()].filter((tag) => tag !== "*");

  return {
    rules,
    config: {
      ALLOWED_TAGS: allowedTags,
      ALLOWED_ATTR: [...allAttributes],
      // FORBID_* win over ALLOWED_*, the hard floor can't be overridden
      FORBID_TAGS: [...HTML_FORBIDDEN_TAGS],
      FORBID_ATTR: [...HTML_FORBIDDEN_ATTRIBUTES],
      ALLOWED_URI_REGEXP: HTML_ALLOWED_URI_REGEXP,
      ALLOW_ARIA_ATTR: false,
      // data-* attributes can trigger behavior in the host app (e.g. Stimulus `data-action`)
      ALLOW_DATA_ATTR: false,
      ALLOW_UNKNOWN_PROTOCOLS: false,
      FORCE_BODY: true,
    },
  };
};

export type HtmlSanitizer = (html: string, allowlist?: HtmlAllowlist) => string;

/**
 * Creates the HTML sanitizer for content from Flows.
 *
 * Uses a separate DOMPurify instance so the hooks don't change the default instance that the host app
 * might use.
 *
 * @param createDOMPurify - default export of `dompurify`
 */
export const createHtmlSanitizer = (createDOMPurify: DOMPurify): HtmlSanitizer => {
  let purify: DOMPurify | undefined;
  let resolved: { allowlist: HtmlAllowlist | undefined; value: ResolvedAllowlist } | undefined;
  let activeRules: Map<string, Set<string>> | undefined;

  const restrictAttributesPerTag = (node: Element, event: UponSanitizeAttributeHookEvent): void => {
    const name = event.attrName.toLowerCase();
    if (isForbiddenAttribute(name)) {
      event.keepAttr = false;
      return;
    }
    const tag = node.nodeName.toLowerCase();
    const allowed = activeRules?.get(tag)?.has(name) || activeRules?.get("*")?.has(name);
    if (!allowed) event.keepAttr = false;
  };

  const checkUrls = (node: Element): void => {
    // Second check with the same URL parser the browser uses, ALLOWED_URI_REGEXP already removes most
    const href = node.getAttribute("href");
    if (href !== null && !isSafeUrl(href)) node.removeAttribute("href");
    // DOMPurify allows `data:` in `img src`, images can only use http, https and relative URLs
    const src = node.getAttribute("src");
    if (src !== null && !isSafeUrl(src, SAFE_IMAGE_URL_PROTOCOLS)) node.removeAttribute("src");

    // Prevent the opened page from accessing `window.opener`
    if (node.hasAttribute("target")) node.setAttribute("rel", "noopener noreferrer");
  };

  const getPurify = (): DOMPurify | undefined => {
    if (purify) return purify;
    if (typeof window === "undefined") return undefined;
    purify = createDOMPurify(window);
    purify.addHook("uponSanitizeAttribute", restrictAttributesPerTag);
    purify.addHook("afterSanitizeAttributes", checkUrls);
    return purify;
  };

  return (html, allowlist) => {
    const instance = getPurify();
    // DOMPurify returns the input unchanged when it can't run (e.g. on the server), render nothing
    if (!instance?.isSupported) return "";

    if (!resolved || resolved.allowlist !== allowlist) {
      resolved = { allowlist, value: resolveHtmlAllowlist(allowlist) };
    }
    const { rules, config } = resolved.value;
    activeRules = rules;
    try {
      return instance.sanitize(html, config);
    } finally {
      activeRules = undefined;
    }
  };
};
