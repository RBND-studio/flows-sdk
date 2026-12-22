import type { Config, DOMPurify, UponSanitizeAttributeHookEvent } from "dompurify";
import { log } from "./log";
import {
  type AllowedLinkDomains,
  getConfiguredAllowedLinkDomains,
  isAllowedLinkDomain,
} from "./link-domains";
import {
  BLOCKED_LINK_DOMAIN_MESSAGE,
  isSafeUrl,
  SAFE_IMAGE_URL_PROTOCOLS,
  warnBlockedUrl,
} from "./url";

/**
 * Allowed HTML tags, each with the attributes allowed on it. Attributes listed under `"*"` are
 * allowed on every allowed tag. `"aria-*"` and `"data-*"` allow every attribute with that prefix.
 *
 * @example
 * ```ts
 * { p: [], strong: [], a: ["href", "target", "rel"], "*": ["class", "aria-*"] }
 * ```
 */
export type HtmlAllowlistRules = Record<string, readonly string[]>;

/**
 * - `none`: no HTML, only the text with its line breaks.
 * - `strict`: text formatting, headings, lists and links.
 * - `default`: `strict` plus `div`, images, tables, and `title`, `role`, `aria-*` and filtered inline
 *   `style` on every tag.
 * - `relaxed`: `default` plus simple SVG icons and the `class` attribute on every tag.
 * - `deprecated`: DOMPurify's default allowlist, without filtering. Use it only while
 *   moving content to another preset, it will be removed in a future major version.
 */
export type HtmlAllowlistPreset = "none" | "strict" | "default" | "relaxed" | "deprecated";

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
  span: [],
  h1: [],
  h2: [],
  h3: [],
  h4: [],
  h5: [],
  h6: [],
  ul: [],
  ol: [],
  li: [],
  blockquote: [],
  pre: [],
  code: [],
  hr: [],
  small: [],
  sub: [],
  sup: [],
  mark: [],
  del: [],
  ins: [],
  kbd: [],
  a: ["href", "target", "rel"],
};
const DEFAULT_RULES: HtmlAllowlistRules = {
  ...STRICT_RULES,
  div: [],
  img: ["src", "alt", "width", "height"],
  table: [],
  thead: [],
  tbody: [],
  tfoot: [],
  tr: [],
  th: ["colspan", "rowspan"],
  td: ["colspan", "rowspan"],
  caption: [],
  "*": ["style", "title", "role", "aria-*"],
};
const SVG_ICON_ATTRIBUTES: readonly string[] = [
  "viewBox",
  "width",
  "height",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "opacity",
  "fill-rule",
  "clip-rule",
  "xmlns",
];
const RELAXED_RULES: HtmlAllowlistRules = {
  ...DEFAULT_RULES,
  svg: SVG_ICON_ATTRIBUTES,
  g: SVG_ICON_ATTRIBUTES,
  path: SVG_ICON_ATTRIBUTES,
  circle: SVG_ICON_ATTRIBUTES,
  rect: SVG_ICON_ATTRIBUTES,
  ellipse: SVG_ICON_ATTRIBUTES,
  line: SVG_ICON_ATTRIBUTES,
  polyline: SVG_ICON_ATTRIBUTES,
  polygon: SVG_ICON_ATTRIBUTES,
  "*": [...(DEFAULT_RULES["*"] ?? []), "class"],
};

export const HTML_ALLOWLIST_PRESETS: Readonly<
  Record<Exclude<HtmlAllowlistPreset, "none" | "deprecated">, HtmlAllowlistRules>
> = {
  strict: STRICT_RULES,
  default: DEFAULT_RULES,
  relaxed: RELAXED_RULES,
};

/**
 * DOMPurify's default allowlist: keeps `class`, `id`, `style`, `<style>`, SVG, MathML, forms and
 * media, removes scripts and event handlers. `FORCE_BODY` keeps a leading `<style>`. Link targets and
 * `allowedLinkDomains` are checked like in the other presets.
 */
const DEPRECATED_CONFIG: Config = { FORCE_BODY: true, ADD_ATTR: ["target"] };

const REL_SECURITY_TOKENS = ["noopener", "noreferrer"];

/**
 * Link targets that don't name a frame or window, an empty one means the current one like `_self`.
 * A named target like `target="checkout"` navigates the frame or window of the page with that name,
 * so it opens a new tab instead (`target="_new"` is usually meant that way).
 */
const BROWSING_CONTEXT_KEYWORDS = ["_blank", "_self", "_parent", "_top", ""];
const TARGET_ATTRIBUTES = ["target", "formtarget"];

/**
 * Attributes that hold a link or a form target, checked against `isSafeUrl` and `allowedLinkDomains`
 */
const LINK_URL_ATTRIBUTES = ["href", "xlink:href", "action", "formaction"];

/**
 * Allows `http:`, `https:`, `mailto:`, `tel:`, `sms:` and relative URLs (path, query, hash). A first
 * filter, `isSafeUrl` checks the URLs it keeps again.
 * Blocks protocol relative URLs like `//example.com`. DOMPurify removes whitespace and control
 * characters from the value before testing it, and tests every attribute that can hold a URL.
 */
export const HTML_ALLOWED_URI_REGEXP =
  /^(?:(?:https?|mailto|tel|sms):|[^a-z\\/]|\/(?![/\\])|[a-z][a-z\d+.-]*(?:[^a-z\d+.:-]|$))/i;

/**
 * Attribute patterns allowed in rules, every other entry with `*` is ignored
 */
const ATTRIBUTE_PATTERNS = ["aria-*", "data-*"] as const;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * CSS properties kept in inline `style`. Browsers list the longhand properties of a declaration
 * (`margin` becomes `margin-top`, `margin-right`, ...), so shorthands are covered by their longhands.
 */
const CSS_ALLOWED_PROPERTIES: ReadonlySet<string> = new Set([
  "color",
  "background-color",
  "opacity",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "text-align",
  "text-transform",
  "text-indent",
  "white-space",
  "white-space-collapse",
  "white-space-trim",
  "text-wrap-mode",
  "text-wrap-style",
  "vertical-align",
  "alignment-baseline",
  "baseline-shift",
  "baseline-source",
  "overflow-wrap",
  "word-break",
  "box-sizing",
  "width",
  "height",
  "aspect-ratio",
  "object-fit",
  "display",
  "gap",
  "row-gap",
  "column-gap",
  "order",
  // Shorthands, for CSS parsers that don't split them into longhands
  "font",
  "text-decoration",
  "margin",
  "padding",
  "border",
  "overflow",
  "flex",
  "list-style",
  "grid-template",
  "grid-column",
  "grid-row",
]);
const CSS_ALLOWED_PREFIXES: readonly string[] = [
  "font-",
  "text-align-",
  "text-decoration-",
  "margin-",
  "padding-",
  "border-",
  "min-",
  "max-",
  "overflow-",
  "flex-",
  "align-",
  "justify-",
  "grid-template-",
  "grid-column-",
  "grid-row-",
  "list-style-",
];

/**
 * CSS values that can load resources, show other parts of the page or run code. Also matches any
 * backslash, so CSS escapes that the parser kept can't hide a function name.
 */
const UNSAFE_CSS_VALUE =
  /\\|url\(|src\(|image\(|image-set\(|cross-fade\(|element\(|paint\(|expression\(|attr\(|-moz-binding|behavior/i;

const isAllowedCssProperty = (name: string): boolean =>
  // `border-image-*`, `list-style-image` and others load images
  !name.includes("image") &&
  (CSS_ALLOWED_PROPERTIES.has(name) ||
    CSS_ALLOWED_PREFIXES.some((prefix) => name.startsWith(prefix)));

/**
 * Keeps only allowed CSS properties with safe values in the `style` attribute. Uses the declarations
 * the browser parsed, so escapes and shorthands are already resolved.
 */
const filterInlineStyle = (node: Element): void => {
  if (!node.hasAttribute("style")) return;
  const style = (node as Partial<ElementCSSInlineStyle>).style;
  if (!style) {
    node.removeAttribute("style");
    return;
  }
  const names: string[] = [];
  for (let i = 0; i < style.length; i++) names.push(style.item(i));
  for (const name of names) {
    const value = style.getPropertyValue(name);
    // An empty value is a longhand of a shorthand with `var()`, drop it too
    if (!isAllowedCssProperty(name.toLowerCase()) || !value || UNSAFE_CSS_VALUE.test(value)) {
      style.removeProperty(name);
    }
  }
  // Write back what was checked, so the browser renders exactly these declarations
  const cssText = style.cssText;
  if (cssText) node.setAttribute("style", cssText);
  else node.removeAttribute("style");
};

/**
 * SVG attributes are CSS values too (`fill="url(...)"` loads a resource), and `href` on SVG elements
 * other than links references other content.
 */
const filterSvgAttributes = (node: Element): void => {
  if (node.namespaceURI !== SVG_NAMESPACE) return;
  for (const attribute of Array.from(node.attributes)) {
    if (attribute.name === "style") continue;
    const isLinkHref = attribute.name === "href" && node.localName === "a";
    if (
      (attribute.name === "href" && !isLinkHref) ||
      (!isLinkHref && UNSAFE_CSS_VALUE.test(attribute.value))
    ) {
      node.removeAttribute(attribute.name);
    }
  }
};

const BLOCK_TEXT_TAGS: ReadonlySet<string> = new Set([
  "p",
  "div",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
]);
const NON_TEXT_TAGS: ReadonlySet<string> = new Set(["script", "style", "template", "noscript"]);

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Elements in the HTML can replace properties: `<img name="body">` the `body` of the document, and a
// field named `childNodes` the property of its form (DOM clobbering). The getters of the prototypes
// return the real values.
const getOriginalProperty = (prototype: Node, name: string, node: Node): unknown =>
  Object.getOwnPropertyDescriptor(prototype, name)?.get?.call(node);
const getBody = (doc: Document): HTMLElement | null =>
  getOriginalProperty(Document.prototype, "body", doc) as HTMLElement | null;
const getChildNodes = (node: Node): Node[] =>
  Array.from(getOriginalProperty(Node.prototype, "childNodes", node) as NodeListOf<ChildNode>);

/**
 * Browsers limit nesting to about 512 levels, but some HTML gets past the limit of Chrome and would
 * overflow the stack
 */
const MAX_TEXT_DEPTH = 1000;

/**
 * The `none` preset: the text of the HTML, escaped, with `<br>` for line breaks and the ends of
 * paragraphs, blocks, list items, headings and table rows.
 */
const htmlToText = (html: string): string => {
  // Block data isn't validated at runtime, `parseFromString(undefined)` would show "undefined"
  if (typeof html !== "string" || !html || typeof DOMParser === "undefined") return "";
  let body: HTMLElement | null;
  try {
    // DOMParser documents are inert: no scripts run and no images load
    body = getBody(new DOMParser().parseFromString(html, "text/html"));
  } catch {
    return "";
  }
  if (!body) return "";

  let text = "";
  const lineBreak = (): void => {
    text += "\n";
  };
  const walk = (parent: Node, preformatted: boolean, depth: number): void => {
    if (depth > MAX_TEXT_DEPTH) return;
    for (const node of getChildNodes(parent)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const value = node.nodeValue ?? "";
        text += preformatted ? value : value.replace(/[\t\n\f\r ]+/g, " ");
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = (node as Element).localName;
      if (NON_TEXT_TAGS.has(tag)) continue;
      if (tag === "br") {
        lineBreak();
        continue;
      }
      // Blocks start and end on their own line, nested blocks don't add empty lines
      const isBlock = BLOCK_TEXT_TAGS.has(tag);
      if (isBlock && text && !text.endsWith("\n")) lineBreak();
      walk(node, preformatted || tag === "pre", depth + 1);
      if (isBlock && !text.endsWith("\n")) lineBreak();
      // Keep table cells apart: `<td>Plan</td><td>$10</td>` reads "Plan $10"
      if ((tag === "td" || tag === "th") && !/\s$/.test(text)) text += " ";
    }
  };
  walk(body, false, 0);

  return text
    .trim()
    .split("\n")
    .map((line) => escapeHtml(line.trim()))
    .join("<br>");
};

/**
 * - `text`: the `none` preset, text only
 * - `deprecated`: DOMPurify's defaults, only link targets and `allowedLinkDomains` are checked
 * - `preset`: the other presets, with inline CSS and SVG filtering
 * - `custom`: your own rules, applied as written
 */
type AllowlistMode = "text" | "deprecated" | "preset" | "custom";

interface ResolvedAllowlist {
  mode: AllowlistMode;
  /** Allowed attributes per tag, `"*"` for every tag */
  rules: Map<string, Set<string>>;
  /** Allowed attribute prefixes per tag (`aria-`, `data-`), `"*"` for every tag */
  patterns: Map<string, string[]>;
  config: Config;
}

const warnedMessages = new Set<string>();
const warnOnce = (message: string): void => {
  if (warnedMessages.has(message)) return;
  warnedMessages.add(message);
  log.warn(message);
};

const resolveRules = (
  allowlist: HtmlAllowlist | undefined,
): { mode: AllowlistMode; rules: HtmlAllowlistRules } => {
  if (allowlist === undefined) return { mode: "preset", rules: DEFAULT_RULES };
  if (typeof allowlist === "string") {
    if (allowlist === "none") return { mode: "text", rules: {} };
    if (allowlist === "deprecated") return { mode: "deprecated", rules: {} };
    if (Object.prototype.hasOwnProperty.call(HTML_ALLOWLIST_PRESETS, allowlist))
      return { mode: "preset", rules: HTML_ALLOWLIST_PRESETS[allowlist] };
    warnOnce(`Unknown htmlAllowlist preset "${String(allowlist)}", using "default".`);
    return { mode: "preset", rules: DEFAULT_RULES };
  }
  if (typeof allowlist === "object" && allowlist !== null)
    return { mode: "custom", rules: allowlist };
  warnOnce(`Invalid htmlAllowlist, using "default".`);
  return { mode: "preset", rules: DEFAULT_RULES };
};

/**
 * Resolves the allowlist to the DOMPurify config. Your own rules are applied as written: any tag and
 * attribute they list is kept.
 */
export const resolveHtmlAllowlist = (allowlist: HtmlAllowlist | undefined): ResolvedAllowlist => {
  const rules = new Map<string, Set<string>>();
  const patterns = new Map<string, string[]>();
  const allAttributes = new Set<string>();
  const { mode, rules: resolvedRules } = resolveRules(allowlist);
  const usedPatterns = new Set<string>();

  for (const [tagKey, attributes] of Object.entries(resolvedRules)) {
    const tag = tagKey.toLowerCase();
    const allowedAttributes = new Set<string>();
    const allowedPatterns: string[] = [];
    for (const attributeKey of Array.isArray(attributes) ? attributes : []) {
      const attribute = String(attributeKey).toLowerCase();
      if (attribute.includes("*")) {
        if ((ATTRIBUTE_PATTERNS as readonly string[]).includes(attribute)) {
          allowedPatterns.push(attribute.slice(0, -1));
          usedPatterns.add(attribute);
        } else {
          warnOnce(
            `htmlAllowlist: "${attribute}" was ignored, only "aria-*" and "data-*" can use "*".`,
          );
        }
        continue;
      }
      allowedAttributes.add(attribute);
      allAttributes.add(attribute);
    }
    rules.set(tag, allowedAttributes);
    if (allowedPatterns.length) patterns.set(tag, allowedPatterns);
  }

  const allowedTags = [...rules.keys()].filter((tag) => tag !== "*");

  return {
    mode,
    rules,
    patterns,
    config:
      mode === "deprecated"
        ? DEPRECATED_CONFIG
        : {
            ALLOWED_TAGS: allowedTags,
            ALLOWED_ATTR: [...allAttributes],
            ALLOWED_URI_REGEXP: HTML_ALLOWED_URI_REGEXP,
            // Only when the rules list the pattern, the per tag check below still applies
            ALLOW_ARIA_ATTR: usedPatterns.has("aria-*"),
            // data-* attributes can trigger behavior in the host app (e.g. Stimulus `data-action`)
            ALLOW_DATA_ATTR: usedPatterns.has("data-*"),
            ALLOW_UNKNOWN_PROTOCOLS: false,
            FORCE_BODY: true,
          },
  };
};

// Global set by `@flows/js` `init()` and `@flows/react` `FlowsProvider`, read by every package that
// renders HTML
interface FlowsWindow {
  __flows_htmlAllowlist?: HtmlAllowlist;
}

/**
 * Returns the `htmlAllowlist` option set in `@flows/js` `init()` or `@flows/react` `FlowsProvider`.
 */
export const getConfiguredHtmlAllowlist = (): HtmlAllowlist | undefined =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as FlowsWindow).__flows_htmlAllowlist;

export interface SanitizeHtmlOptions {
  /**
   * HTML to keep. Defaults to the `htmlAllowlist` option set in `@flows/js` `init()` or
   * `@flows/react` `FlowsProvider`, or `"default"` when that isn't set.
   */
  htmlAllowlist?: HtmlAllowlist;
  /**
   * Domains links may point to, links to other domains lose their `href`. Defaults to the
   * `allowedLinkDomains` option set in `@flows/js` `init()` or `@flows/react` `FlowsProvider`.
   * `null` turns the domain check off.
   */
  allowedLinkDomains?: AllowedLinkDomains | null;
}

export type HtmlSanitizer = (html: string, options?: SanitizeHtmlOptions) => string;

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
  let active: ResolvedAllowlist | undefined;
  let activeAllowedLinkDomains: unknown;

  const isAllowedAttribute = (tag: string, name: string): boolean => {
    if (active?.rules.get(tag)?.has(name) || active?.rules.get("*")?.has(name)) return true;
    const prefixes = [...(active?.patterns.get(tag) ?? []), ...(active?.patterns.get("*") ?? [])];
    return prefixes.some((prefix) => name.startsWith(prefix) && name.length > prefix.length);
  };

  const restrictAttributesPerTag = (node: Element, event: UponSanitizeAttributeHookEvent): void => {
    if (!active || active.mode === "deprecated") return;
    if (!isAllowedAttribute(node.nodeName.toLowerCase(), event.attrName.toLowerCase())) {
      event.keepAttr = false;
    }
  };

  // `<form><input name="getAttribute">` replaces the method of the form. DOMPurify removes forms that
  // replace a method it uses itself, like `setAttribute`.
  const getAttribute = (node: Element, name: string): string | null =>
    Element.prototype.getAttribute.call(node, name);

  const checkLinkDomains = (node: Element): void => {
    for (const attribute of LINK_URL_ATTRIBUTES) {
      const value = getAttribute(node, attribute);
      if (value === null || isAllowedLinkDomain(value, activeAllowedLinkDomains)) continue;
      // A link keeps its text, like a link with an unsafe URL
      node.removeAttribute(attribute);
      warnBlockedUrl(BLOCKED_LINK_DOMAIN_MESSAGE, value);
    }
  };

  const checkUrls = (node: Element): void => {
    // Second check with the same URL parser the browser uses, ALLOWED_URI_REGEXP already removes most
    for (const attribute of LINK_URL_ATTRIBUTES) {
      const value = getAttribute(node, attribute);
      if (value !== null && !isSafeUrl(value)) node.removeAttribute(attribute);
    }
    checkLinkDomains(node);
    // DOMPurify allows `data:` in `img src`, images can only use http, https and relative URLs
    const src = getAttribute(node, "src");
    if (src !== null && !isSafeUrl(src, SAFE_IMAGE_URL_PROTOCOLS)) node.removeAttribute("src");
  };

  const checkLinkTargets = (node: Element): void => {
    for (const attribute of TARGET_ATTRIBUTES) {
      const value = getAttribute(node, attribute);
      if (value !== null && !BROWSING_CONTEXT_KEYWORDS.includes(value.trim().toLowerCase())) {
        node.setAttribute(attribute, "_blank");
      }
    }
    // Prevent the opened page from accessing `window.opener`, keep the other `rel` values
    if (getAttribute(node, "target") !== null) {
      const tokens = (getAttribute(node, "rel") ?? "")
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token && token !== "opener" && !REL_SECURITY_TOKENS.includes(token));
      node.setAttribute("rel", [...tokens, ...REL_SECURITY_TOKENS].join(" "));
    }
  };

  const afterSanitizeAttributes = (node: Element): void => {
    if (!active) return;
    // DOMPurify's defaults as they are, plus `allowedLinkDomains`
    if (active.mode === "deprecated") {
      checkLinkDomains(node);
    } else {
      // Your own rules are applied as written
      if (active.mode === "preset") {
        filterSvgAttributes(node);
        filterInlineStyle(node);
      }
      checkUrls(node);
    }
    // Last, `filterSvgAttributes` can remove `rel`
    checkLinkTargets(node);
  };

  const getPurify = (): DOMPurify | undefined => {
    if (purify) return purify;
    if (typeof window === "undefined") return undefined;
    purify = createDOMPurify(window);
    purify.addHook("uponSanitizeAttribute", restrictAttributesPerTag);
    purify.addHook("afterSanitizeAttributes", afterSanitizeAttributes);
    return purify;
  };

  return (html, options) => {
    const allowlist =
      options?.htmlAllowlist === undefined ? getConfiguredHtmlAllowlist() : options.htmlAllowlist;
    const allowedLinkDomains =
      options?.allowedLinkDomains === undefined
        ? getConfiguredAllowedLinkDomains()
        : options.allowedLinkDomains;

    if (!resolved || resolved.allowlist !== allowlist) {
      resolved = { allowlist, value: resolveHtmlAllowlist(allowlist) };
    }
    if (resolved.value.mode === "text") return htmlToText(html);

    const instance = getPurify();
    // DOMPurify returns the input unchanged when it can't run (e.g. on the server), render nothing
    if (!instance?.isSupported) return "";

    active = resolved.value;
    activeAllowedLinkDomains = allowedLinkDomains;
    try {
      return instance.sanitize(html, active.config);
    } finally {
      active = undefined;
      activeAllowedLinkDomains = undefined;
    }
  };
};
