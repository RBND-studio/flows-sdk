import { log } from "./log";

/**
 * URL schemes that links rendered from Flows content may use. Relative URLs (path, query, hash) are
 * also allowed. Keep in sync with the URL validation in the Flows backend.
 */
export const SAFE_URL_PROTOCOLS: readonly string[] = ["http:", "https:", "mailto:"];

/**
 * URL schemes that images in content from Flows may use, together with relative URLs.
 */
export const SAFE_IMAGE_URL_PROTOCOLS: readonly string[] = ["http:", "https:"];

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
 * Returns `true` for absolute URLs with one of the `protocols` (`http:`, `https:` and `mailto:` by
 * default) and for relative URLs (path, query, hash). Everything else, for example `javascript:`,
 * `data:` or protocol relative `//example.com`, is unsafe.
 *
 * The value is parsed with the WHATWG URL parser, the same one the browser uses when it follows a link,
 * so whitespace, control characters, tabs or newlines inside the scheme and mixed case are normalized
 * the same way before the scheme is checked.
 */
export const isSafeUrl = (
  value: string,
  protocols: readonly string[] = SAFE_URL_PROTOCOLS,
): boolean => {
  const absoluteUrl = parseUrl(value);
  if (absoluteUrl) return protocols.includes(absoluteUrl.protocol);

  // Relative URLs resolve to the base origin. A different origin means a protocol relative URL like
  // `//example.com` or `\\example.com`.
  const relativeUrl = parseUrl(value, `${RELATIVE_BASE_ORIGIN}/`);
  return relativeUrl?.origin === RELATIVE_BASE_ORIGIN;
};

const warnedUrls = new Set<string>();

/**
 * Returns the URL if it is safe to render as a link (see `isSafeUrl`), otherwise `undefined`.
 * Empty values return `undefined` without a warning.
 */
export const getSafeUrl = (value?: string | null): string | undefined => {
  if (!value) return undefined;
  if (isSafeUrl(value)) return value;

  // Components can render many times, warn only once per URL.
  if (!warnedUrls.has(value)) {
    warnedUrls.add(value);
    log.warn(
      `Blocked unsafe URL. Only ${SAFE_URL_PROTOCOLS.join(", ")} and relative URLs are allowed:`,
      value,
    );
  }
  return undefined;
};
