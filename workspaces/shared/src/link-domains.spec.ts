// cspell:words Fevil
import { afterEach, describe, expect, it, vi } from "vitest";
import { getConfiguredAllowedLinkDomains, isAllowedLinkDomain } from "./link-domains";
import { log } from "./log";

const CURRENT_HOST = "app.example.org";
const isAllowed = (value: string, allowedLinkDomains: unknown): boolean =>
  isAllowedLinkDomain(value, allowedLinkDomains, CURRENT_HOST);

describe("isAllowedLinkDomain", () => {
  describe("option not set", () => {
    it.each([
      "https://evil.com",
      "http://customer.com.evil.com/login",
      "mailto:phish@evil.com",
      "/about",
    ])("should allow %j", (value) => {
      expect(isAllowed(value, undefined)).toBe(true);
      expect(isAllowed(value, null)).toBe(true);
    });
  });

  it("should block values that aren't strings", () => {
    for (const value of [{ host: "evil.example" }, ["/about"], 5]) {
      expect(isAllowed(value as unknown as string, ["customer.com"])).toBe(false);
    }
  });

  it("should block a URL over 2000 characters without parsing it", () => {
    expect(isAllowedLinkDomain("/".padEnd(2000, "a"), ["customer.com"])).toBe(true);
    const parse = vi.spyOn(globalThis, "URL");
    expect(isAllowedLinkDomain("/".padEnd(2001, "a"), ["customer.com"])).toBe(false);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(isAllowedLinkDomain("/".padEnd(2001, "a"), undefined)).toBe(true);
  });

  describe("exact domain", () => {
    const domains = ["customer.com"];

    it.each([
      "https://customer.com",
      "https://customer.com/login?next=/home#top",
      "http://customer.com",
      "https://CUSTOMER.COM/path",
      "https://Customer.Com",
      "https://customer.com./path",
      "https://customer.com:8443/path",
      "https://user:pass@customer.com/",
      "https://evil.com@customer.com/",
      "https://ｃｕｓｔｏｍｅｒ．ｃｏｍ/",
    ])("should allow %j", (value) => {
      expect(isAllowed(value, domains)).toBe(true);
    });

    it.each([
      // Credentials: the host is evil.com
      "https://customer.com@evil.com",
      "https://customer.com:password@evil.com/login",
      "https://customer.com%40evil.com@evil.com",
      // Path and query
      "https://evil.com/customer.com",
      "https://evil.com/?customer.com",
      "https://evil.com#customer.com",
      // Suffix and prefix tricks
      "https://customer.com.evil.com",
      "https://customer.com.evil.com/login",
      "https://evilcustomer.com",
      "https://evil-customer.com",
      "https://customer.co",
      "https://customer.com..",
      // Subdomains need a wildcard
      "https://app.customer.com",
      "https://a.b.customer.com",
      // Absolute URLs that look relative to the browser on a http page
      "http:evil.com",
      "https:/evil.com",
      "https:\\\\evil.com",
      // Paths that become a link to another host where a router or server reuses them
      "https://customer.com//evil.example/login",
      "/.//evil.example/login",
      "/%2F%2Fevil.example/login",
    ])("should block %j", (value) => {
      expect(isAllowed(value, domains)).toBe(false);
    });
  });

  describe("wildcard domain", () => {
    const domains = ["*.customer.com"];

    it.each([
      "https://app.customer.com",
      "https://a.b.customer.com/path",
      "https://APP.Customer.COM./path",
      "https://app.customer.com:3000",
    ])("should allow %j", (value) => {
      expect(isAllowed(value, domains)).toBe(true);
    });

    it.each([
      "https://customer.com",
      "https://customer.com.",
      "https://evilcustomer.com",
      "https://app.customer.com.evil.com",
      "https://app.customer.com@evil.com",
    ])("should block %j", (value) => {
      expect(isAllowed(value, domains)).toBe(false);
    });

    it("should allow both the domain and subdomains when both are listed", () => {
      const both = ["customer.com", "*.customer.com"];
      expect(isAllowed("https://customer.com", both)).toBe(true);
      expect(isAllowed("https://a.b.customer.com", both)).toBe(true);
      expect(isAllowed("https://customer.com.evil.com", both)).toBe(false);
    });
  });

  describe("normalizing entries", () => {
    it("should ignore case and the trailing dot", () => {
      expect(isAllowed("https://customer.com/path", ["CUSTOMER.COM."])).toBe(true);
      expect(isAllowed("https://app.customer.com", ["*.Customer.Com"])).toBe(true);
      expect(isAllowed("https://customer.com", [" customer.com "])).toBe(true);
    });

    it("should match international domains in unicode and punycode", () => {
      expect(isAllowed("https://bücher.de/shop", ["bücher.de"])).toBe(true);
      expect(isAllowed("https://xn--bcher-kva.de/shop", ["bücher.de"])).toBe(true);
      expect(isAllowed("https://bücher.de/shop", ["xn--bcher-kva.de"])).toBe(true);
      expect(isAllowed("https://BÜCHER.de/shop", ["bücher.de"])).toBe(true);
      expect(isAllowed("https://shop.bücher.de", ["*.xn--bcher-kva.de"])).toBe(true);
      // Look alike domain with a Cyrillic "е"
      expect(isAllowed("https://customеr.com", ["customer.com"])).toBe(false);
    });

    it("should match IP addresses and localhost exactly", () => {
      expect(isAllowed("http://127.0.0.1:3000/", ["127.0.0.1"])).toBe(true);
      expect(isAllowed("http://[::1]:3000/", ["[::1]"])).toBe(true);
      expect(isAllowed("http://localhost:3000/", ["localhost"])).toBe(true);
      expect(isAllowed("http://127.0.0.2/", ["127.0.0.1"])).toBe(false);
    });

    it.each([
      "https://customer.com",
      "customer.com/path",
      "customer.com:443",
      "customer.com:8443",
      "user@customer.com",
      "customer.com?x",
      "*",
      "*customer.com",
      "app.*.customer.com",
      "**.customer.com",
      "*.127.0.0.1",
      "",
      " ",
      "customer .com",
      42,
      null,
    ])("should ignore invalid entry %j with a warning", (entry) => {
      const warn = vi.spyOn(log, "warn");
      expect(isAllowed("https://customer.com", [entry])).toBe(false);
      expect(isAllowed("https://evil.com", [entry])).toBe(false);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(JSON.stringify(entry)));
    });

    it("should keep valid entries next to invalid ones", () => {
      expect(isAllowed("https://customer.com", ["https://evil.com", "customer.com"])).toBe(true);
      expect(isAllowed("https://evil.com", ["https://evil.com", "customer.com"])).toBe(false);
    });

    it("should block all absolute links when the option is not an array", () => {
      const warn = vi.spyOn(log, "warn");
      expect(isAllowed("https://customer.com", "customer.com")).toBe(false);
      expect(isAllowed("https://customer.com", { "customer.com": true })).toBe(false);
      expect(isAllowed("/relative", "customer.com")).toBe(true);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("must be an array"));
    });

    it("should only allow relative links with an empty array", () => {
      expect(isAllowed("https://customer.com", [])).toBe(false);
      expect(isAllowed("mailto:hello@customer.com", [])).toBe(false);
      expect(isAllowed("/about", [])).toBe(true);
    });
  });

  describe("relative urls and the current host", () => {
    it.each([
      "/about",
      "/about?search=test#section",
      "?search=test",
      "#section",
      "about",
      "./about",
      "../about",
      "/test@evil.com",
      "",
    ])("should always allow relative url %j", (value) => {
      expect(isAllowed(value, ["customer.com"])).toBe(true);
    });

    it("should allow absolute urls to the current host", () => {
      expect(isAllowed(`https://${CURRENT_HOST}/settings`, ["customer.com"])).toBe(true);
      expect(isAllowed(`http://${CURRENT_HOST.toUpperCase()}:8080/`, ["customer.com"])).toBe(true);
      expect(isAllowed(`https://${CURRENT_HOST}.evil.com/`, ["customer.com"])).toBe(false);
      expect(isAllowed(`https://${CURRENT_HOST}@evil.com/`, ["customer.com"])).toBe(false);
    });

    it.each([
      "//evil.com/login",
      "\\\\evil.com/login",
      "/\\evil.com/login",
      " //evil.com/login",
      "//customer.com@evil.com",
    ])("should check protocol relative url %j by the host it reaches", (value) => {
      expect(isAllowed(value, ["customer.com"])).toBe(false);
    });

    it("should allow protocol relative urls to allowed hosts", () => {
      expect(isAllowed("//docs.customer.com/help", ["*.customer.com"])).toBe(true);
      expect(isAllowed(`//${CURRENT_HOST}/settings`, ["customer.com"])).toBe(true);
    });

    it("should not allow anything extra without a current host", () => {
      expect(isAllowedLinkDomain("https://evil.com", ["customer.com"], "")).toBe(false);
    });

    it("should use the host of the current page by default", () => {
      expect(isAllowedLinkDomain(`${window.location.origin}/path`, ["customer.com"])).toBe(true);
    });
  });

  describe("mailto", () => {
    const domains = ["customer.com", "*.customer.com"];

    it.each([
      "mailto:hello@customer.com",
      "mailto:Hello@CUSTOMER.COM",
      "mailto:hello@support.customer.com",
      "mailto:a@customer.com,b@app.customer.com",
      "mailto:hello@customer.com?subject=Hi&body=evil.com",
      "mailto:hello@customer.com?cc=team@customer.com&bcc=log@app.customer.com",
      "mailto:hello%40customer.com",
      "mailto:?subject=Hi",
      "mailto:",
    ])("should allow %j", (value) => {
      expect(isAllowed(value, domains)).toBe(true);
    });

    it.each([
      "mailto:phish@evil.com",
      "mailto:hello@customer.com.evil.com",
      "mailto:hello@customer.com,phish@evil.com",
      "mailto:hello@customer.com;phish@evil.com",
      "mailto:hello@customer.com?cc=phish@evil.com",
      "mailto:hello@customer.com?CC=phish@evil.com",
      "mailto:hello@customer.com?bcc=phish@evil.com",
      "mailto:hello@customer.com?%62cc=phish@evil.com",
      "mailto:?to=phish@evil.com",
      "mailto:customer.com@evil.com",
      "mailto:phish%40evil.com",
      "mailto:Name%20%3Cphish@evil.com%3E",
      "mailto:hello@customer.com%20(phish@evil.com)",
      "mailto:support",
      "mailto:hello@",
      "mailto:%E0%A4%A",
      // One recipient that hides another address: whitespace or several `@`
      "mailto:b@evil.com%20a@customer.com",
      "mailto:b@evil.com%09a@customer.com",
      "mailto:b@evil.com@customer.com",
      "mailto:phish@evil.com%20%3Chello@customer.com%3E",
      "mailto:Name%20%3Chello@customer.com%20b@evil.com%3E",
      "mailto:hello@customer.com?cc=b@evil.com%20a@customer.com",
    ])("should block %j", (value) => {
      expect(isAllowed(value, domains)).toBe(false);
    });

    it("should allow mailto links to allowed domains with a display name", () => {
      expect(isAllowed("mailto:Support%20%3Chello@customer.com%3E", domains)).toBe(true);
      expect(isAllowed("mailto:%20hello@customer.com%20,%20team@customer.com", domains)).toBe(true);
    });

    it("should keep plus addresses in every header", () => {
      expect(isAllowed("mailto:support+billing@customer.com", domains)).toBe(true);
      expect(
        isAllowed(
          "mailto:a@customer.com?cc=support+billing@customer.com&bcc=x+y@customer.com",
          domains,
        ),
      ).toBe(true);
      expect(isAllowed("mailto:a@customer.com?cc=support+billing@evil.com", domains)).toBe(false);
    });
  });

  describe("tel and sms", () => {
    const domains = ["customer.com"];

    it.each(["tel:+1234567890", "sms:+1234567890", "sms:+1234567890?body=Hi"])(
      "should allow %j, it has no domain",
      (value) => {
        expect(isAllowed(value, domains)).toBe(true);
        expect(isAllowed(value, [])).toBe(true);
      },
    );
  });
});

describe("getConfiguredAllowedLinkDomains", () => {
  afterEach(() => {
    delete (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains;
  });

  it("should read the option from the window", () => {
    expect(getConfiguredAllowedLinkDomains()).toBeUndefined();
    const domains = ["customer.com"];
    (window as { __flows_allowedLinkDomains?: unknown }).__flows_allowedLinkDomains = domains;
    expect(getConfiguredAllowedLinkDomains()).toBe(domains);
  });
});
