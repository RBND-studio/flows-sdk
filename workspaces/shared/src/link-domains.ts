import { log } from "./log";

/**
 * Domains that links in content from Flows may point to, for example
 * `["customer.com", "*.customer.com"]`.
 *
 * - `customer.com` matches only `customer.com`.
 * - `*.customer.com` matches every subdomain, like `app.customer.com` or `a.b.customer.com`, but not
 *   `customer.com` itself.
 *
 * Same as host sources in a Content Security Policy, except that ports are ignored. Entries are host
 * names only, without a scheme, port or path.
 */
export type AllowedLinkDomains = readonly string[];

interface DomainRule {
  /** Normalized host name, for wildcard rules the part after `*.` */
  host: string;
  wildcard: boolean;
}

// Global set by `@flows/js` `init()` and `@flows/react` `FlowsProvider`, read by every package that
// renders links
interface FlowsWindow {
  __flows_allowedLinkDomains?: unknown;
}

/**
 * Returns the `allowedLinkDomains` option set in `@flows/js` `init()` or `@flows/react` `FlowsProvider`.
 */
export const getConfiguredAllowedLinkDomains = (): unknown =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as FlowsWindow).__flows_allowedLinkDomains;

const warnedMessages = new Set<string>();
const warnOnce = (message: string): void => {
  if (warnedMessages.has(message)) return;
  warnedMessages.add(message);
  log.warn(message);
};

const parseUrl = (value: string, base?: string): URL | null => {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
};

/**
 * Longer URLs are refused without parsing them. Safari takes over a second to parse some host names
 * of 40,000 characters, and browsers have no useful limit of their own (Chrome allows 2 MB).
 */
export const MAX_URL_LENGTH = 2000;

/**
 * Whether a value from Flows can be checked as a URL. Data from the API can hold any type: `new URL()`
 * reads an object as the relative URL `[object Object]`, but a router link like `next/link` builds a
 * URL from the properties of the object.
 */
export const isUrlString = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_URL_LENGTH;

// Reserved top level domain (RFC 2606), only used to resolve relative URLs
const RELATIVE_BASE_ORIGIN = "https://flows-relative-url.invalid";

// Only a host with a dot, colon or bracket after parsing, a domain or an IP address, is another
// site. `https://customer.com//profile`, which `/{{ user.team }}/profile` gives without the user
// property, keeps working.
const reachesAnotherSite = (path: string): boolean => {
  const url = parseUrl(path, `${RELATIVE_BASE_ORIGIN}/`);
  if (!url) return false;
  // A path that starts with `//` names its host, even when that is the host of the base
  if (path.startsWith("//") || url.origin !== RELATIVE_BASE_ORIGIN) return /[.:[]/.test(url.host);
  return url.pathname.startsWith("//") && reachesAnotherSite(url.pathname);
};

/**
 * Whether a URL path can turn into a link to another site: a path that normalizes to `//host`, like
 * `/.//evil.example`, or does once `%2F` and `%5C` are decoded, like `/%2F/evil.example`. The
 * browser keeps such a path on the page's host, but a router or server that decodes the path or
 * reuses it as a URL, for example in a trailing slash redirect, sends the user to that host.
 */
export const isHostLeavingPath = (pathname: string): boolean =>
  reachesAnotherSite(pathname) ||
  reachesAnotherSite(pathname.replace(/%2f/gi, "/").replace(/%5c/gi, "\\"));

/**
 * Normalizes a host name the way the browser does before it connects: lowercase, international domain
 * names in their punycode form (`bücher.de` → `xn--bcher-kva.de`), without the trailing dot of a fully
 * qualified name (`customer.com.`). Returns `null` for values that are not a host name.
 */
const normalizeHost = (value: string): string | null => {
  const isIpv6 = /^\[[\da-f:.]+\]$/i.test(value);
  // Only a host name: no scheme, credentials, port, path, query, hash or wildcard
  if (!value || (!isIpv6 && /[\s/\\?#@:*]/.test(value))) return null;
  const url = parseUrl(`https://${value}/`);
  if (!url || url.port || url.pathname !== "/") return null;
  const host = url.hostname.replace(/\.$/, "");
  return host || null;
};

const isIpAddress = (host: string): boolean =>
  host.startsWith("[") || /^\d+\.\d+\.\d+\.\d+$/.test(host);

const parseRule = (entry: unknown): DomainRule | null => {
  if (typeof entry !== "string") return null;
  const value = entry.trim();
  const wildcard = value.startsWith("*.");
  const host = normalizeHost(wildcard ? value.slice(2) : value);
  if (!host) return null;
  // `*.1.2.3.4` can't match anything
  if (wildcard && isIpAddress(host)) return null;
  return { host, wildcard };
};

const resolvedRules = new WeakMap<object, DomainRule[]>();

/**
 * Resolves the option to matching rules. Invalid entries are ignored with a warning, a value that is not
 * an array allows no domain at all, so a mistake never allows more than intended.
 */
const resolveRules = (allowedLinkDomains: unknown): DomainRule[] => {
  if (!Array.isArray(allowedLinkDomains)) {
    warnOnce(
      'allowedLinkDomains must be an array of domains, like ["customer.com"]. Links to other sites are blocked.',
    );
    return [];
  }
  const cached = resolvedRules.get(allowedLinkDomains);
  if (cached) return cached;

  const rules: DomainRule[] = [];
  for (const entry of allowedLinkDomains as unknown[]) {
    const rule = parseRule(entry);
    if (rule) rules.push(rule);
    else
      warnOnce(
        `allowedLinkDomains: ${JSON.stringify(entry)} is not a valid domain and was ignored. Use a host name like "customer.com" or "*.customer.com", without a scheme, port or path.`,
      );
  }
  resolvedRules.set(allowedLinkDomains, rules);
  return rules;
};

const matchesRules = (host: string, rules: DomainRule[]): boolean =>
  rules.some((rule) => (rule.wildcard ? host.endsWith(`.${rule.host}`) : host === rule.host));

const MAILTO_RECIPIENT_HEADERS = ["to", "cc", "bcc"];

/**
 * Returns the domains of all recipients of a `mailto:` URL, including the `to`, `cc` and `bcc`
 * headers, or `null` if any recipient can't be parsed.
 */
const getMailtoDomains = (url: URL): string[] | null => {
  const recipients: string[] = [];
  const addRecipients = (list: string): void => {
    // Mail clients accept both `,` and `;` between addresses
    recipients.push(...list.split(/[,;]/));
  };
  try {
    addRecipients(decodeURIComponent(url.pathname));
    // Not `URLSearchParams`: it decodes `+` as a space, in `mailto:` it's part of the address
    for (const pair of url.search.slice(1).split("&")) {
      const separator = pair.indexOf("=");
      if (separator === -1) continue;
      const key = decodeURIComponent(pair.slice(0, separator)).toLowerCase();
      if (MAILTO_RECIPIENT_HEADERS.includes(key)) {
        addRecipients(decodeURIComponent(pair.slice(separator + 1)));
      }
    }
  } catch {
    return null;
  }

  const domains: string[] = [];
  for (const recipient of recipients) {
    const value = recipient.trim();
    if (!value) continue;
    // `Name <hello@customer.com>`: the address is in angle brackets, the name can't hold another one
    const bracketed = /^([^<>]*)<([^<>]*)>$/.exec(value);
    if (bracketed?.[1]?.includes("@")) return null;
    const address = (bracketed?.[2] ?? value).trim();
    // Exactly one address: no whitespace and one `@`, so mail clients can't read another recipient
    const at = address.indexOf("@");
    if (at === -1 || at !== address.lastIndexOf("@") || /\s/.test(address)) return null;
    const domain = normalizeHost(address.slice(at + 1));
    if (!domain) return null;
    domains.push(domain);
  }
  return domains;
};

/**
 * Returns `true` if a link may point to `value` with the `allowedLinkDomains` option.
 *
 * - Without the option (`undefined` or `null`) every URL is allowed.
 * - Relative URLs and absolute URLs to the host of the current page are allowed, they can't leave
 *   the site. Protocol relative URLs (`//host`, `\\host`) are checked by the host they reach, and
 *   paths that can turn into a link to another host (see `isHostLeavingPath`) are blocked.
 * - `http:` and `https:` URLs need their host to match the option, ports are ignored.
 * - `mailto:` URLs need the domain of every recipient (including `cc` and `bcc`) to match the option.
 * - `tel:` and `sms:` URLs have no domain and are always allowed.
 *
 * Hosts are compared after parsing with the WHATWG URL parser, so `https://customer.com@evil.com`
 * (credentials) or `https://customer.com.evil.com` are matched against `evil.com` and
 * `customer.com.evil.com`.
 */
export const isAllowedLinkDomain = (
  value: string,
  allowedLinkDomains: unknown,
  currentHost: string = typeof window === "undefined" ? "" : window.location.hostname,
): boolean => {
  if (allowedLinkDomains === undefined || allowedLinkDomains === null) return true;
  if (!isUrlString(value)) return false;

  let url = parseUrl(value);
  if (!url) {
    const resolved = parseUrl(value, `${RELATIVE_BASE_ORIGIN}/`);
    if (!resolved) return false;
    if (resolved.origin === RELATIVE_BASE_ORIGIN) return !isHostLeavingPath(resolved.pathname);
    // `//host`, `\\host` and `/\host` go to another host
    url = resolved;
  }

  const rules = resolveRules(allowedLinkDomains);

  if (url.protocol === "http:" || url.protocol === "https:") {
    const host = url.hostname.replace(/\.$/, "");
    if (!host || isHostLeavingPath(url.pathname)) return false;
    // Same host as a relative URL would reach
    if (currentHost && host === currentHost.toLowerCase().replace(/\.$/, "")) return true;
    return matchesRules(host, rules);
  }

  if (url.protocol === "mailto:") {
    const domains = getMailtoDomains(url);
    return domains !== null && domains.every((domain) => matchesRules(domain, rules));
  }

  // Phone numbers have no domain
  if (url.protocol === "tel:" || url.protocol === "sms:") return true;

  return false;
};
