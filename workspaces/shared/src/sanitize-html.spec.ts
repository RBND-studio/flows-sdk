import DOMPurify, { type DOMPurify as DOMPurifyType } from "dompurify";
import { describe, expect, it, vi } from "vitest";
import { createHtmlSanitizer, HTML_ALLOWED_URI_REGEXP } from "./sanitize-html";
import { isSafeUrl } from "./url";
import { log } from "./log";

const sanitizeHtml = createHtmlSanitizer(DOMPurify);

describe("sanitizeHtml", () => {
  it("should keep text formatting", () => {
    const html =
      "<p>Hello <strong>bold</strong> <b>b</b> <em>em</em> <i>i</i> <u>u</u> <s>s</s> <code>code</code><br></p>" +
      "<ul><li>one</li></ul><ol><li>two</li></ol>";
    expect(sanitizeHtml(html)).toBe(html);
    expect(sanitizeHtml(html, "strict")).toBe(html);
    expect(sanitizeHtml(html, "relaxed")).toBe(html);
  });

  it("should keep safe links", () => {
    expect(sanitizeHtml('<a href="https://flows.sh">Flows</a>')).toBe(
      '<a href="https://flows.sh">Flows</a>',
    );
    expect(sanitizeHtml('<a href="/about">About</a>')).toBe('<a href="/about">About</a>');
    expect(sanitizeHtml('<a href="mailto:hello@flows.sh">Mail</a>')).toBe(
      '<a href="mailto:hello@flows.sh">Mail</a>',
    );
  });

  it("should force rel on links with target", () => {
    expect(sanitizeHtml('<a href="https://flows.sh" target="_blank">Flows</a>')).toBe(
      '<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>',
    );
    expect(sanitizeHtml('<a href="https://flows.sh" target="_blank" rel="opener">Flows</a>')).toBe(
      '<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>',
    );
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java&#x09;script:alert(1)",
    "java&#x0A;script:alert(1)",
    "&#x20;javascript:alert(1)",
    "&#x01;javascript:alert(1)",
    "data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;",
    "vbscript:alert(1)",
    "//example.com",
    "/\\example.com",
  ])("should remove unsafe href %j", (href) => {
    expect(sanitizeHtml(`<a href="${href}">Click</a>`)).toBe("<a>Click</a>");
  });

  it("should remove forms and form controls", () => {
    const html =
      '<form action="https://evil.example" method="post"><input name="password" type="password">' +
      "<textarea>t</textarea><select><option>o</option></select><button>Log in</button></form>";
    const result = sanitizeHtml(html);
    expect(result).not.toMatch(/<(form|input|textarea|select|option|button)\b/);
    expect(result).not.toContain("evil.example");
  });

  it("should remove style tags and attributes", () => {
    const result = sanitizeHtml(
      '<style>body { display: none }</style><p style="position: fixed; inset: 0">Hello</p>',
    );
    expect(result).toBe("<p>Hello</p>");
  });

  it("should remove scripts, media and embeds", () => {
    expect(
      sanitizeHtml(
        '<script>alert(1)</script><video src="x"></video><iframe src="https://evil.example"></iframe>' +
          '<svg><script>alert(1)</script></svg><object data="x"></object><embed src="x">',
        "relaxed",
      ),
    ).toBe("");
  });

  it("should remove event handlers", () => {
    expect(sanitizeHtml('<p onclick="alert(1)">Hi</p><img src="/a.png" onerror="alert(1)">')).toBe(
      '<p>Hi</p><img src="/a.png">',
    );
  });

  it("should remove attributes outside the allowlist", () => {
    expect(
      sanitizeHtml(
        '<p class="fixed inset-0" id="app" data-action="click->admin#delete" aria-label="x" title="t">Hi</p>',
      ),
    ).toBe("<p>Hi</p>");
  });

  it("should remove link attributes from other tags", () => {
    expect(sanitizeHtml('<p href="https://flows.sh" target="_blank" rel="opener">Hi</p>')).toBe(
      "<p>Hi</p>",
    );
  });

  it("should keep text of removed tags", () => {
    expect(sanitizeHtml("<h1>Title</h1><span>Text</span>")).toBe("TitleText");
  });

  it("should not change the default DOMPurify instance", () => {
    sanitizeHtml("<p>init</p>");
    expect(DOMPurify.sanitize('<a href="https://flows.sh" target="_blank">x</a>')).toBe(
      '<a href="https://flows.sh">x</a>',
    );
  });

  it("should return empty string when DOMPurify can't run", () => {
    const createUnsupported = (() => ({
      isSupported: false,
      addHook: () => undefined,
      sanitize: (html: string) => html,
    })) as unknown as DOMPurifyType;
    expect(createHtmlSanitizer(createUnsupported)("<img src=x onerror=alert(1)>")).toBe("");
  });
});

describe("sanitizeHtml presets", () => {
  const example =
    '<div class="max-w-[400px]"><img alt="Welcome" class="rounded" height="213" src="/welcome.png" width="400" title="t">' +
    '<h2 class="text-lg">Heading</h2><p class="text-center">Hello <span class="font-bold">there</span></p></div>';

  it("strict should keep only text formatting and links", () => {
    expect(sanitizeHtml(example, "strict")).toBe("Heading<p>Hello there</p>");
  });

  it("default should add div and img without class", () => {
    const expected =
      '<div><img alt="Welcome" height="213" src="/welcome.png" width="400">Heading<p>Hello there</p></div>';
    expect(sanitizeHtml(example, "default")).toBe(expected);
    expect(sanitizeHtml(example)).toBe(expected);
  });

  it("relaxed should add span, headings and class", () => {
    expect(sanitizeHtml(example, "relaxed")).toBe(
      '<div class="max-w-[400px]"><img alt="Welcome" class="rounded" height="213" src="/welcome.png" width="400">' +
        '<h2 class="text-lg">Heading</h2><p class="text-center">Hello <span class="font-bold">there</span></p></div>',
    );
  });

  it("should fall back to default for unknown presets", () => {
    const warn = vi.spyOn(log, "warn");
    // @ts-expect-error -- testing invalid input
    expect(sanitizeHtml('<div><img src="/a.png" class="x"></div>', "unknown-preset")).toBe(
      '<div><img src="/a.png"></div>',
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("unknown-preset"));
  });

  it.each(["https://example.com/a.png", "http://example.com/a.png", "/a.png", "a.png", "../a.png"])(
    "should keep img src %j",
    (src) => {
      expect(sanitizeHtml(`<img src="${src}">`)).toBe(`<img src="${src}">`);
    },
  );

  it.each([
    "data:image/png;base64,iVBORw0KGgo=",
    "data:image/svg+xml,&lt;svg onload=alert(1)&gt;",
    "javascript:alert(1)",
    "mailto:hello@flows.sh",
    "//example.com/a.png",
    "blob:https://example.com/uuid",
  ])("should remove img src %j", (src) => {
    expect(sanitizeHtml(`<img src="${src}" alt="a">`)).toBe('<img alt="a">');
  });
});

describe("sanitizeHtml custom rules", () => {
  it("should allow only the listed tags and attributes per tag", () => {
    const rules = { p: [], a: ["href"], "*": ["title"] };
    expect(
      sanitizeHtml(
        '<p title="t" href="/x">Hi <a href="/about" target="_blank" title="l">link</a><em>em</em></p>',
        rules,
      ),
    ).toBe('<p title="t">Hi <a href="/about" title="l">link</a>em</p>');
  });

  it("should accept tags and attributes in any case", () => {
    expect(sanitizeHtml('<p class="x">Hi</p>', { P: ["CLASS"] })).toBe('<p class="x">Hi</p>');
  });

  it("should never allow the hard floor and warn about it", () => {
    const warn = vi.spyOn(log, "warn");
    const rules = {
      p: ["style", "onclick", "OnMouseOver", "class", "action", "srcdoc"],
      script: [],
      iframe: ["src", "srcdoc"],
      form: ["action"],
      input: [],
      button: [],
      style: [],
      svg: [],
      a: ["href", "xlink:href"],
      img: ["src", "srcset"],
    };
    const html =
      '<p style="color: red" onclick="alert(1)" onmouseover="alert(1)" class="ok">Hi</p>' +
      '<script>alert(1)</script><iframe srcdoc="<script>alert(1)</script>"></iframe>' +
      '<form action="https://evil.example"><input name="password"><button>Log in</button></form>' +
      '<style>body { display: none }</style><svg><a href="javascript:alert(1)">x</a></svg>' +
      '<img src="/a.png" srcset="javascript:alert(1) 1x"><a href="javascript:alert(1)">bad</a>';
    expect(sanitizeHtml(html, rules)).toBe(
      '<p class="ok">Hi</p>Log in<img src="/a.png"><a>bad</a>',
    );
    const messages = warn.mock.calls.map((call) => String(call[0]));
    for (const item of ["script", "iframe", "form", "input", "button", "style", "svg"]) {
      expect(messages.some((m) => m.includes(`<${item}>`))).toBe(true);
    }
    for (const item of [
      "style",
      "onclick",
      "onmouseover",
      "srcdoc",
      "action",
      "xlink:href",
      "srcset",
    ]) {
      expect(messages.some((m) => m.includes(`"${item}"`))).toBe(true);
    }
  });

  it("should check src of media allowed in custom rules", () => {
    expect(
      sanitizeHtml('<video src="javascript:alert(1)" poster="javascript:alert(1)"></video>', {
        video: ["src", "poster"],
      }),
    ).toBe("<video></video>");
  });
});

describe("HTML_ALLOWED_URI_REGEXP", () => {
  // DOMPurify removes these characters before testing the regex
  // oxlint-disable-next-line no-control-regex -- matching DOMPurify ATTR_WHITESPACE
  const ATTR_WHITESPACE = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
  const test = (value: string) => HTML_ALLOWED_URI_REGEXP.test(value.replace(ATTR_WHITESPACE, ""));

  it.each([
    "https://example.com",
    "http://example.com",
    "mailto:hello@flows.sh",
    "/about",
    "?search=test",
    "#hash",
    "about",
    "./about",
    "../about",
    "123",
  ])("should match the URL helper for safe %j", (value) => {
    expect(isSafeUrl(value)).toBe(true);
    expect(test(value)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java\tscript:alert(1)",
    " \u0001javascript:alert(1)",
    "data:text/html,x",
    "vbscript:x",
    "tel:+1",
    "a1:x",
    "//example.com",
    "\\\\example.com",
    "/\\example.com",
  ])("should match the URL helper for unsafe %j", (value) => {
    expect(isSafeUrl(value)).toBe(false);
    expect(test(value)).toBe(false);
  });
});
