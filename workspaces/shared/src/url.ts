import {
  type AllowedLinkDomains,
  getConfiguredAllowedLinkDomains,
  isAllowedLinkDomain,
  isHostLeavingPath,
  isUrlString,
  MAX_URL_LENGTH,
} from "./link-domains";
import { log } from "./log";

/**
 * URL schemes that links rendered from Flows content may use. Relative URLs (path, query, hash) are
 * also allowed. Keep in sync with the URL validation in the Flows backend.
 */
export const SAFE_URL_PROTOCOLS: readonly string[] = ["http:", "https:", "mailto:", "tel:", "sms:"];

/**
 * URL schemes that images in content from Flows may use, together with relative URLs.
 */
export const SAFE_IMAGE_URL_PROTOCOLS: readonly string[] = ["http:", "https:"];

/**
 * `rel` of links that open in a new tab: the opened page gets no `window.opener` to navigate this page
 * with, and no `Referer`.
 */
export const NEW_TAB_LINK_REL = "noopener noreferrer";

// Reserved top level domain (RFC 2606), only used to resolve relative URLs.
const RELATIVE_BASE_ORIGIN = "https://flows-relative-url.invalid";

const parseUrl = (value: string, base?: string): URL | null => {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
};

/**
 * Returns `true` for absolute URLs with one of the `protocols` (`http:`, `https:`, `mailto:`, `tel:`
 * and `sms:` by default) and for relative URLs (path, query, hash). Everything else is unsafe, for
 * example `javascript:`, `data:`, protocol relative `//example.com`, or a `http:`, `https:` or
 * relative URL whose path can turn into a link to another site, like `/.//example.com`,
 * `https://customer.com//example.com` or `/%2F/example.com` (see `isHostLeavingPath`). URLs over
 * `MAX_URL_LENGTH` and values that aren't strings are unsafe too.
 *
 * The value is parsed with the WHATWG URL parser, the same one the browser uses when it follows a link,
 * so whitespace, control characters, tabs or newlines inside the scheme and mixed case are normalized
 * the same way before the scheme is checked.
 */
export const isSafeUrl = (
  value: string,
  protocols: readonly string[] = SAFE_URL_PROTOCOLS,
): boolean => {
  if (!isUrlString(value)) return false;
  const absoluteUrl = parseUrl(value);
  if (absoluteUrl) {
    if (!protocols.includes(absoluteUrl.protocol)) return false;
    const isHttp = absoluteUrl.protocol === "http:" || absoluteUrl.protocol === "https:";
    return !(isHttp && isHostLeavingPath(absoluteUrl.pathname));
  }

  // Relative URLs resolve to the base origin. A different origin means a protocol relative URL like
  // `//example.com` or `\\example.com`.
  const relativeUrl = parseUrl(value, `${RELATIVE_BASE_ORIGIN}/`);
  return relativeUrl?.origin === RELATIVE_BASE_ORIGIN && !isHostLeavingPath(relativeUrl.pathname);
};

const warnedUrls = new Set<string>();

/**
 * Logs a warning about a blocked URL, once per URL and message. Components can render many times.
 */
export const warnBlockedUrl = (message: string, value: string): void => {
  // A value from Flows can be an object, turning it into a string can throw
  const key = `${message}\n${typeof value === "string" ? value : typeof value}`;
  if (warnedUrls.has(key)) return;
  warnedUrls.add(key);
  log.warn(message, value);
};

export const UNSAFE_URL_MESSAGE = `Blocked unsafe URL. Only ${SAFE_URL_PROTOCOLS.join(", ")} and relative URLs of up to ${MAX_URL_LENGTH} characters are allowed:`;
export const BLOCKED_LINK_DOMAIN_MESSAGE =
  "Blocked link to a domain that is not in the allowedLinkDomains option:";

export interface SafeUrlOptions {
  /**
   * Domains links may point to. Defaults to the `allowedLinkDomains` option set in `@flows/js` `init()`
   * or `@flows/react` `FlowsProvider`. `null` turns the domain check off.
   */
  allowedLinkDomains?: AllowedLinkDomains | null;
}

/**
 * Returns the URL if it is safe to use as a link, otherwise `undefined`:
 * - the scheme must be `http:`, `https:`, `mailto:`, `tel:` or `sms:`, or the URL must be relative
 * - the path can't turn into a link to another site, like `/.//example.com` or `/%2F/example.com`
 *   do when a router or server reuses or decodes them
 * - it can have up to 2000 characters
 * - with the `allowedLinkDomains` option, the domain must be allowed
 *
 * Blocked URLs log one console warning each. Empty values return `undefined` without a warning.
 *
 * Use it for every URL from Flows that your own components put in `href`, `src` or navigate to. Button
 * and action URLs in component props are already checked.
 *
 * @example
 * ```tsx
 * <a href={getSafeUrl(props.link)}>Learn more</a>
 * ```
 */
export const getSafeUrl = (value?: string | null, options?: SafeUrlOptions): string | undefined => {
  if (!value) return undefined;
  if (!isSafeUrl(value)) {
    warnBlockedUrl(UNSAFE_URL_MESSAGE, value);
    return undefined;
  }
  const allowedLinkDomains =
    options?.allowedLinkDomains === undefined
      ? getConfiguredAllowedLinkDomains()
      : options.allowedLinkDomains;
  if (!isAllowedLinkDomain(value, allowedLinkDomains)) {
    warnBlockedUrl(BLOCKED_LINK_DOMAIN_MESSAGE, value);
    return undefined;
  }
  return value;
};
