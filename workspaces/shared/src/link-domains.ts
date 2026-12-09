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

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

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
  } catch {
    return null;
  }
  for (const [key, value] of url.searchParams) {
    if (MAILTO_RECIPIENT_HEADERS.includes(key.toLowerCase())) addRecipients(value);
  }

  const domains: string[] = [];
  for (const recipient of recipients) {
    const address = recipient.trim();
    if (!address) continue;
    const at = address.lastIndexOf("@");
    if (at === -1) return null;
    // `Name <hello@customer.com>`
    const domain = normalizeHost(address.slice(at + 1).replace(/>$/, ""));
    if (!domain) return null;
    domains.push(domain);
  }
  return domains;
};

/**
 * Returns `true` if a link may point to `value` with the `allowedLinkDomains` option. Expects a URL
 * that passed `isSafeUrl`.
 *
 * - Without the option (`undefined` or `null`) every URL is allowed.
 * - Relative URLs and absolute URLs to the host of the current page are always allowed, they can't
 *   leave the site.
 * - `http:` and `https:` URLs need their host to match the option, ports are ignored.
 * - `mailto:` URLs need the domain of every recipient (including `cc` and `bcc`) to match the option.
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

  const url = parseUrl(value);
  // Relative URL, `isSafeUrl` already made sure it stays on the current origin
  if (!url) return true;

  const rules = resolveRules(allowedLinkDomains);

  if (url.protocol === "http:" || url.protocol === "https:") {
    const host = url.hostname.replace(/\.$/, "");
    if (!host) return false;
    // Same host as a relative URL would reach
    if (currentHost && host === currentHost.toLowerCase().replace(/\.$/, "")) return true;
    return matchesRules(host, rules);
  }

  if (url.protocol === "mailto:") {
    const domains = getMailtoDomains(url);
    return domains !== null && domains.every((domain) => matchesRules(domain, rules));
  }

  return false;
};
