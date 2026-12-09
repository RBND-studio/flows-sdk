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
 */
export type HtmlAllowlistPreset = "none" | "strict" | "default" | "relaxed";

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
  Record<Exclude<HtmlAllowlistPreset, "none">, HtmlAllowlistRules>
> = {
  strict: STRICT_RULES,
  default: DEFAULT_RULES,
  relaxed: RELAXED_RULES,
};

/**
 * Tags that are always removed, whatever the allowlist says: scripts, embedded documents, form
 * controls, style sheets, elements that change the page (`base`, `meta`, `link`), and SVG elements
 * that load or show other content or change attributes over time.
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
  "math",
  "use",
  "foreignobject",
  "image",
  "feimage",
  "animate",
  "animatemotion",
  "animatetransform",
  "set",
];

/**
 * Attributes that are always removed, whatever the allowlist says, together with every `on*` event
 * handler. Keep in sync with the Flows backend.
 */
export const HTML_FORBIDDEN_ATTRIBUTES: readonly string[] = [
  "srcset",
  "srcdoc",
  "action",
  "formaction",
  "xlink:href",
  "http-equiv",
  "is",
];

const REL_SECURITY_TOKENS = ["noopener", "noreferrer"];

const isForbiddenAttribute = (name: string): boolean =>
  name.startsWith("on") || HTML_FORBIDDEN_ATTRIBUTES.includes(name);

/**
 * Allows `http:`, `https:`, `mailto:`, `tel:`, `sms:` and relative URLs (path, query, hash), the same
 * as `isSafeUrl`.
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
  // Text and color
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
  // Box
  "box-sizing",
  "width",
  "height",
  "aspect-ratio",
  "object-fit",
  // Layout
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

/**
 * The `none` preset: the text of the HTML, escaped, with `<br>` for line breaks and the ends of
 * paragraphs, blocks, list items, headings and table rows.
 */
const htmlToText = (html: string): string => {
  if (typeof DOMParser === "undefined") return "";
  let body: HTMLElement;
  try {
    // DOMParser documents are inert: no scripts run and no images load
    body = new DOMParser().parseFromString(html, "text/html").body;
  } catch {
    return "";
  }

  let text = "";
  const lineBreak = (): void => {
    text += "\n";
  };
  const walk = (parent: Node, preformatted: boolean): void => {
    for (const node of Array.from(parent.childNodes)) {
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
      walk(node, preformatted || tag === "pre");
      if (isBlock && !text.endsWith("\n")) lineBreak();
      // Keep table cells apart: `<td>Plan</td><td>$10</td>` reads "Plan $10"
      if ((tag === "td" || tag === "th") && !/\s$/.test(text)) text += " ";
    }
  };
  walk(body, false);

  return text
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "")
    .split("\n")
    .map(escapeHtml)
    .join("<br>");
};

interface ResolvedAllowlist {
  /** `none` preset: text only */
  textOnly: boolean;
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

const resolveRules = (allowlist: HtmlAllowlist | undefined): HtmlAllowlistRules | "none" => {
  if (allowlist === undefined) return DEFAULT_RULES;
  if (typeof allowlist === "string") {
    if (allowlist === "none") return "none";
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
  const patterns = new Map<string, string[]>();
  const allAttributes = new Set<string>();
  const resolvedRules = resolveRules(allowlist);
  const usedPatterns = new Set<string>();

  for (const [tagKey, attributes] of Object.entries(
    resolvedRules === "none" ? {} : resolvedRules,
  )) {
    const tag = tagKey.toLowerCase();
    if (HTML_FORBIDDEN_TAGS.includes(tag)) {
      warnOnce(`htmlAllowlist: <${tag}> is never allowed in content from Flows and was ignored.`);
      continue;
    }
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
    if (allowedPatterns.length) patterns.set(tag, allowedPatterns);
  }

  const allowedTags = [...rules.keys()].filter((tag) => tag !== "*");

  return {
    textOnly: resolvedRules === "none",
    rules,
    patterns,
    config: {
      ALLOWED_TAGS: allowedTags,
      ALLOWED_ATTR: [...allAttributes],
      // FORBID_* win over ALLOWED_*, the hard floor can't be overridden
      FORBID_TAGS: [...HTML_FORBIDDEN_TAGS],
      FORBID_ATTR: [...HTML_FORBIDDEN_ATTRIBUTES],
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
    const name = event.attrName.toLowerCase();
    if (isForbiddenAttribute(name) || !isAllowedAttribute(node.nodeName.toLowerCase(), name)) {
      event.keepAttr = false;
    }
  };

  const checkUrls = (node: Element): void => {
    // Second check with the same URL parser the browser uses, ALLOWED_URI_REGEXP already removes most
    const href = node.getAttribute("href");
    if (href !== null) {
      if (!isSafeUrl(href)) node.removeAttribute("href");
      else if (!isAllowedLinkDomain(href, activeAllowedLinkDomains)) {
        // The link keeps its text, like a link with an unsafe URL
        node.removeAttribute("href");
        warnBlockedUrl(BLOCKED_LINK_DOMAIN_MESSAGE, href);
      }
    }
    // DOMPurify allows `data:` in `img src`, images can only use http, https and relative URLs
    const src = node.getAttribute("src");
    if (src !== null && !isSafeUrl(src, SAFE_IMAGE_URL_PROTOCOLS)) node.removeAttribute("src");

    // Prevent the opened page from accessing `window.opener`, keep the other `rel` values
    if (node.hasAttribute("target")) {
      const tokens = (node.getAttribute("rel") ?? "")
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token && token !== "opener" && !REL_SECURITY_TOKENS.includes(token));
      node.setAttribute("rel", [...tokens, ...REL_SECURITY_TOKENS].join(" "));
    }
  };

  const afterSanitizeAttributes = (node: Element): void => {
    filterSvgAttributes(node);
    filterInlineStyle(node);
    checkUrls(node);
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
    if (resolved.value.textOnly) return htmlToText(html);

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
