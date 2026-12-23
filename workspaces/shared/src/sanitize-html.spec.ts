// cspell:words Fevil
import DOMPurify, { type DOMPurify as DOMPurifyType } from "dompurify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHtmlSanitizer, HTML_ALLOWED_URI_REGEXP, type HtmlAllowlist } from "./sanitize-html";
import { isSafeUrl } from "./url";
import { log } from "./log";

const sanitizeHtml = createHtmlSanitizer(DOMPurify);
const sanitizeWith = (html: string, htmlAllowlist?: HtmlAllowlist): string =>
  sanitizeHtml(html, { htmlAllowlist });

const parse = (html: string): HTMLElement =>
  new DOMParser().parseFromString(html, "text/html").body;

interface FlowsGlobals {
  __flows_htmlAllowlist?: unknown;
  __flows_allowedLinkDomains?: unknown;
}

describe("sanitizeHtml", () => {
  it("should keep text formatting", () => {
    const html =
      "<p>Hello <strong>bold</strong> <b>b</b> <em>em</em> <i>i</i> <u>u</u> <s>s</s> <code>code</code><br></p>" +
      "<ul><li>one</li></ul><ol><li>two</li></ol><h2>Heading</h2><span>span</span>" +
      "<blockquote>quote</blockquote><pre>pre</pre><hr><small>small</small><sub>sub</sub><sup>sup</sup>" +
      "<mark>mark</mark><del>del</del><ins>ins</ins><kbd>kbd</kbd>";
    expect(sanitizeHtml(html)).toBe(html);
    expect(sanitizeWith(html, "strict")).toBe(html);
    expect(sanitizeWith(html, "relaxed")).toBe(html);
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

  it("should keep phone links", () => {
    expect(
      sanitizeHtml('<a href="tel:+1234567890">Call</a><a href="sms:+1234567890">Text</a>'),
    ).toBe('<a href="tel:+1234567890">Call</a><a href="sms:+1234567890">Text</a>');
    expect(
      sanitizeHtml('<a href="tel:+1234567890">Call</a>', { allowedLinkDomains: ["customer.com"] }),
    ).toBe('<a href="tel:+1234567890">Call</a>');
  });

  it("should force rel on links with target", () => {
    expect(sanitizeHtml('<a href="https://flows.sh" target="_blank">Flows</a>')).toBe(
      '<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>',
    );
    expect(sanitizeHtml('<a href="https://flows.sh" target="_blank" rel="opener">Flows</a>')).toBe(
      '<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>',
    );
    // Other rel values stay, `opener` can't undo `noopener`
    expect(
      sanitizeHtml(
        '<a href="https://flows.sh" target="_blank" rel="sponsored NOFOLLOW opener noopener">Flows</a>',
      ),
    ).toBe(
      '<a href="https://flows.sh" target="_blank" rel="sponsored nofollow noopener noreferrer">Flows</a>',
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
    const result = sanitizeWith(html, "relaxed");
    expect(result).not.toMatch(/<(form|input|textarea|select|option|button)\b/);
    expect(result).not.toContain("evil.example");
  });

  it("should remove style tags and filter style attributes", () => {
    expect(
      sanitizeHtml(
        '<style>body { display: none }</style><p style="position: fixed; inset: 0">Hello</p>',
      ),
    ).toBe("<p>Hello</p>");
  });

  it("should remove scripts, media and embeds", () => {
    expect(
      sanitizeWith(
        '<script>alert(1)</script><video src="x"></video><iframe src="https://evil.example"></iframe>' +
          '<svg><script>alert(1)</script></svg><object data="x"></object><embed src="x"><math><mi>x</mi></math>',
        "relaxed",
      ),
    ).toBe("<svg></svg>");
  });

  it("should remove event handlers", () => {
    expect(sanitizeHtml('<p onclick="alert(1)">Hi</p><img src="/a.png" onerror="alert(1)">')).toBe(
      '<p>Hi</p><img src="/a.png">',
    );
  });

  it("should remove attributes outside the allowlist", () => {
    expect(
      sanitizeHtml(
        '<p class="fixed inset-0" id="app" data-action="click->admin#delete" aria-label="x" title="t" role="note">Hi</p>',
      ),
    ).toBe('<p aria-label="x" title="t" role="note">Hi</p>');
  });

  it("should keep an empty target, which means the current tab", () => {
    expect(
      sanitizeHtml('<a href="https://flows.sh" target="">Flows</a>', { htmlAllowlist: "default" }),
    ).toBe('<a href="https://flows.sh" target="" rel="noopener noreferrer">Flows</a>');
  });

  it.each(["checkout", "_new", "_blank_"])(
    "should open the named target %j in a new tab",
    (target) => {
      for (const htmlAllowlist of ["strict", "default", "relaxed", "deprecated"] as const) {
        expect(
          sanitizeHtml(`<a href="https://flows.sh" target="${target}">Flows</a>`, {
            htmlAllowlist,
          }),
        ).toBe('<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>');
      }
    },
  );

  it("should keep target keywords in any case and with whitespace", () => {
    expect(sanitizeHtml('<a href="/x" target=" _BLANK ">x</a>')).toBe(
      '<a href="/x" target="_BLANK" rel="noopener noreferrer">x</a>',
    );
  });

  it.each(["_blank", "_self", "_parent", "_top"])("should keep target %j", (target) => {
    expect(sanitizeHtml(`<a href="/x" target="${target}">x</a>`)).toBe(
      `<a href="/x" target="${target}" rel="noopener noreferrer">x</a>`,
    );
  });

  it("should check targets of forms from custom rules", () => {
    expect(
      sanitizeWith(
        '<form action="/join" target="checkout"><button formtarget="checkout">Join</button></form>',
        { form: ["action", "target"], button: ["formtarget"] },
      ),
    ).toBe(
      '<form action="/join" target="_blank" rel="noopener noreferrer"><button formtarget="_blank">Join</button></form>',
    );
  });

  it("should fail closed when page elements replace the options (DOM clobbering)", () => {
    const flowsWindow = window as FlowsGlobals;
    flowsWindow.__flows_htmlAllowlist = document.createElement("a");
    flowsWindow.__flows_allowedLinkDomains = document.createElement("img");
    try {
      expect(
        sanitizeHtml('<p style="color: red">Hi <a href="https://evil.example">there</a></p>'),
      ).toBe("Hi there");
      expect(
        sanitizeHtml('<a href="https://evil.example">there</a>', { htmlAllowlist: "strict" }),
      ).toBe("<a>there</a>");
    } finally {
      flowsWindow.__flows_htmlAllowlist = undefined;
      flowsWindow.__flows_allowedLinkDomains = undefined;
    }
  });

  it("should remove link attributes from other tags", () => {
    expect(sanitizeHtml('<p href="https://flows.sh" target="_blank" rel="opener">Hi</p>')).toBe(
      "<p>Hi</p>",
    );
  });

  it("should keep text of removed tags", () => {
    expect(sanitizeHtml("<section>Title</section><font>Text</font>")).toBe("TitleText");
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

describe("sanitizeHtml allowedLinkDomains", () => {
  const allowedLinkDomains = ["customer.com", "*.customer.com"];

  it("should keep links to allowed domains and relative links", () => {
    const html =
      '<a href="https://customer.com/help">Help</a><a href="https://docs.customer.com">Docs</a>' +
      '<a href="/settings">Settings</a><a href="#top">Top</a><a href="mailto:hi@customer.com">Mail</a>';
    expect(sanitizeHtml(html, { htmlAllowlist: "strict", allowedLinkDomains })).toBe(html);
  });

  it.each([
    "https://evil.com/login",
    "https://customer.com@evil.com/login",
    "https://evil.com/customer.com",
    "https://customer.com.evil.com/login",
    "HTTPS://EVIL.COM",
    "mailto:phish@evil.com",
    "mailto:hi@customer.com?cc=phish@evil.com",
  ])("should remove href to %j and keep the text", (href) => {
    const warn = vi.spyOn(log, "warn");
    expect(
      sanitizeHtml(`<p>Go to <a href="${href}" target="_blank">your account</a></p>`, {
        htmlAllowlist: "strict",
        allowedLinkDomains,
      }),
    ).toBe('<p>Go to <a target="_blank" rel="noopener noreferrer">your account</a></p>');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("allowedLinkDomains"), href);
  });

  it("should not restrict domains without the option", () => {
    expect(sanitizeWith('<a href="https://evil.com">x</a>', "strict")).toBe(
      '<a href="https://evil.com">x</a>',
    );
    expect(sanitizeHtml('<a href="https://evil.com">x</a>', { allowedLinkDomains: null })).toBe(
      '<a href="https://evil.com">x</a>',
    );
  });

  it("should check href on every tag a custom allowlist allows it on", () => {
    expect(
      sanitizeHtml('<p href="https://evil.com">x</p>', {
        htmlAllowlist: { p: ["href"] },
        allowedLinkDomains: ["customer.com"],
      }),
    ).toBe("<p>x</p>");
  });

  it("should not affect images", () => {
    expect(sanitizeHtml('<img src="https://cdn.evil.com/a.png">', { allowedLinkDomains })).toBe(
      '<img src="https://cdn.evil.com/a.png">',
    );
  });
});

describe("sanitizeHtml options", () => {
  afterEach(() => {
    const flowsWindow = window as FlowsGlobals;
    delete flowsWindow.__flows_htmlAllowlist;
    delete flowsWindow.__flows_allowedLinkDomains;
  });

  it("should read the options set by init() or FlowsProvider", () => {
    const flowsWindow = window as FlowsGlobals;
    flowsWindow.__flows_htmlAllowlist = "none";
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    expect(sanitizeHtml("<p>Hello <b>there</b></p>")).toBe("Hello there");

    flowsWindow.__flows_htmlAllowlist = "strict";
    expect(sanitizeHtml('<a href="https://evil.com/global">x</a>')).toBe("<a>x</a>");
  });

  it("should let options override the configured ones", () => {
    const flowsWindow = window as FlowsGlobals;
    flowsWindow.__flows_htmlAllowlist = "none";
    flowsWindow.__flows_allowedLinkDomains = ["customer.com"];
    expect(
      sanitizeHtml('<a href="https://evil.com/override">x</a>', {
        htmlAllowlist: "strict",
        allowedLinkDomains: null,
      }),
    ).toBe('<a href="https://evil.com/override">x</a>');
    expect(
      sanitizeHtml('<a href="https://customer.com/override">x</a>', {
        htmlAllowlist: "strict",
        allowedLinkDomains: ["other.com"],
      }),
    ).toBe("<a>x</a>");
  });
});

describe("sanitizeHtml presets", () => {
  // Shaped like content in production: inline flex layouts, an icon, a table, headings and classes
  const example =
    '<div class="max-w-[400px]" style="display: flex; gap: 8px; position: absolute; top: 0">' +
    '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor">' +
    '<path d="M5 12h14" stroke-width="2"></path></svg>' +
    '<img alt="Welcome" class="rounded" height="213" src="/welcome.png" width="400" title="t">' +
    '<h2 class="text-lg">Heading</h2><p class="text-center">Hello <span class="font-bold">there</span></p>' +
    '<table><tbody><tr><td colspan="2">Cell</td></tr></tbody></table></div>';

  it("none should keep only the text and line breaks", () => {
    expect(sanitizeWith(example, "none")).toBe("Heading<br>Hello there<br>Cell");
  });

  it("strict should keep text formatting, headings and links", () => {
    expect(sanitizeWith(example, "strict")).toBe(
      "<h2>Heading</h2><p>Hello <span>there</span></p>Cell",
    );
  });

  it("default should add div, img, tables and filtered style without class", () => {
    const expected =
      '<div style="display: flex; gap: 8px;"><img alt="Welcome" height="213" src="/welcome.png" width="400" title="t">' +
      '<h2>Heading</h2><p>Hello <span>there</span></p><table><tbody><tr><td colspan="2">Cell</td></tr></tbody></table></div>';
    expect(sanitizeWith(example, "default")).toBe(expected);
    expect(sanitizeHtml(example)).toBe(expected);
  });

  it("relaxed should add class and SVG icons", () => {
    const result = sanitizeWith(example, "relaxed");
    expect(result).toContain('<div class="max-w-[400px]" style="display: flex;');
    expect(result).toContain(
      '<svg class="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor">' +
        '<path d="M5 12h14" stroke-width="2"></path></svg>',
    );
    expect(result).toContain('<img alt="Welcome" class="rounded"');
    expect(result).not.toContain("position");
  });

  it("should fall back to default for unknown presets", () => {
    const warn = vi.spyOn(log, "warn");
    // @ts-expect-error -- testing invalid input
    expect(sanitizeWith('<div><img src="/a.png" class="x"></div>', "unknown-preset")).toBe(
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

describe("sanitizeHtml none preset", () => {
  it("should turn blocks and br into line breaks", () => {
    expect(
      sanitizeWith(
        "<h1>Title</h1><p>First<br>Second</p><div><p>Nested</p></div><ul><li>One</li><li>Two</li></ul>" +
          "<table><tr><td>A</td><td>B</td></tr><tr><td>C</td></tr></table>",
        "none",
      ),
    ).toBe("Title<br>First<br>Second<br>Nested<br>One<br>Two<br>A B<br>C");
  });

  it("should collapse whitespace from the source but keep preformatted text", () => {
    expect(sanitizeWith("<p>\n  Hello\n  world  </p><pre>a\nb</pre>", "none")).toBe(
      "Hello world<br>a<br>b",
    );
  });

  it("should escape text and decode entities once", () => {
    expect(sanitizeWith("<p>Tom &amp; Jerry &lt;b&gt; \"x\" 'y'</p>", "none")).toBe(
      "Tom &amp; Jerry &lt;b&gt; &quot;x&quot; &#39;y&#39;",
    );
  });

  it("should not show script, style, template or noscript text", () => {
    // In the body: at the start these go to <head>, where `<p>` ends a noscript and shows as text
    const result = sanitizeWith(
      "<p>Visible</p><script>alert(1)</script><style>p { color: red }</style><template><p>t</p></template>" +
        "<noscript><p>n</p></noscript><img src=x onerror=alert(1)>",
      "none",
    );
    expect(result).toBe("Visible");
  });

  it("should only output text and br", () => {
    const result = sanitizeWith(
      '<a href="javascript:alert(1)">link</a><svg><style>x</style></svg><math><mtext> math</mtext></math>' +
        '<p>&lt;img src=x onerror=alert(1)&gt;</p><br><br><b onclick="x">bold</b>',
      "none",
    );
    expect(result.replace(/<br>/g, "")).not.toMatch(/[<>]/);
    expect(result).toBe("link math<br>&lt;img src=x onerror=alert(1)&gt;<br><br><br>bold");
  });

  it("should not take long for many line breaks", () => {
    const html = `<pre>\n\na${"\n".repeat(100_000)}b\n\n</pre>`;
    expect(sanitizeWith(html, "none")).toBe(`a${"<br>".repeat(100_000)}b`);
  });

  it("should render nothing for a missing field", () => {
    for (const value of [undefined, null, 1, ""]) {
      expect(sanitizeWith(value as unknown as string, "none")).toBe("");
    }
  });

  it("should not need DOMPurify", () => {
    const createUnsupported = (() => ({
      isSupported: false,
      addHook: () => undefined,
      sanitize: (html: string) => html,
    })) as unknown as DOMPurifyType;
    expect(createHtmlSanitizer(createUnsupported)("<p>Hi</p>", { htmlAllowlist: "none" })).toBe(
      "Hi",
    );
  });

  it("should return empty string without a DOM", () => {
    vi.stubGlobal("DOMParser", undefined);
    try {
      expect(sanitizeWith("<p>Hi</p>", "none")).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("sanitizeHtml inline style", () => {
  const styleOf = (html: string): CSSStyleDeclaration | undefined =>
    parse(sanitizeHtml(html)).querySelector<HTMLElement>("[style]")?.style;

  it("should keep text, color, box and layout properties", () => {
    const style = styleOf(
      '<div style="display: flex; flex-direction: column; gap: 8px; align-items: center; justify-content: space-between; ' +
        "padding: 4px 8px; margin: 0 auto; color: #333; background-color: #fff; border: 1px solid red; " +
        "border-radius: 4px; font: bold 14px/1.5 Arial; text-align: center; text-decoration: underline; " +
        "width: 100px; max-width: 100%; min-height: 10px; aspect-ratio: 1; overflow: hidden; " +
        'grid-template-columns: 1fr 1fr; list-style-type: square; white-space: nowrap; opacity: 0.5">x</div>',
    );
    expect(style).toBeDefined();
    expect(style?.getPropertyValue("display")).toBe("flex");
    expect(style?.getPropertyValue("flex-direction")).toBe("column");
    expect(style?.getPropertyValue("row-gap")).toBe("8px");
    expect(style?.getPropertyValue("align-items")).toBe("center");
    expect(style?.getPropertyValue("justify-content")).toBe("space-between");
    expect(style?.getPropertyValue("padding-left")).toBe("8px");
    expect(style?.getPropertyValue("margin-left")).toBe("auto");
    expect(style?.getPropertyValue("color")).toBeTruthy();
    expect(style?.getPropertyValue("background-color")).toBeTruthy();
    expect(style?.getPropertyValue("border-top-style")).toBe("solid");
    expect(style?.getPropertyValue("border-top-left-radius")).toBe("4px");
    expect(style?.getPropertyValue("font-weight")).toBe("bold");
    expect(style?.getPropertyValue("line-height")).toBe("1.5");
    expect(style?.getPropertyValue("text-align")).toBe("center");
    expect(style?.getPropertyValue("text-decoration-line")).toBe("underline");
    expect(style?.getPropertyValue("width")).toBe("100px");
    expect(style?.getPropertyValue("max-width")).toBe("100%");
    expect(style?.getPropertyValue("overflow-x")).toBe("hidden");
    expect(style?.getPropertyValue("grid-template-columns")).toBe("1fr 1fr");
    expect(style?.getPropertyValue("list-style-type")).toBe("square");
    expect(style?.getPropertyValue("opacity")).toBe("0.5");
  });

  it.each([
    "position: fixed",
    "inset: 0",
    "top: 0; left: 0",
    "z-index: 2147483647",
    "transform: scale(10)",
    "translate: 10px",
    "float: left",
    "content: 'x'",
    "filter: blur(2px)",
    "clip-path: circle(50%)",
    "cursor: pointer",
    "pointer-events: none",
    "animation: spin 1s",
    "transition: all 1s",
    "background-image: url(https://evil.example/track.png)",
    "background-image: \\75 rl(https://evil.example/track.png)",
    "background-image: image-set('https://evil.example/a.png' 1x)",
    "border-image-source: url(https://evil.example/a.png)",
    "list-style-image: url(https://evil.example/a.png)",
    "width: expression(alert(1))",
    "-moz-binding: url(https://evil.example/x.xml#x)",
    "behavior: url(x.htc)",
  ])("should remove %j", (declaration) => {
    expect(sanitizeHtml(`<p style="${declaration}">x</p>`)).toBe("<p>x</p>");
  });

  it("should keep only the color of background", () => {
    const style = styleOf('<p style="background: red url(https://evil.example/a.png)">x</p>');
    expect(style?.getPropertyValue("background-color")).toBe("red");
    expect(style?.getPropertyValue("background-image")).toBe("");
    expect(style?.length).toBe(1);
  });

  it("should resolve CSS escapes before checking", () => {
    expect(sanitizeHtml('<p style="color: \\72 ed">x</p>')).toBe('<p style="color: red;">x</p>');
  });

  it("should keep style from custom rules as written", () => {
    expect(
      sanitizeHtml('<p style="position: fixed; color: red">x</p>', {
        htmlAllowlist: { p: ["style"] },
      }),
    ).toBe('<p style="position: fixed; color: red">x</p>');
  });
});

describe("sanitizeHtml SVG", () => {
  const svgRules: HtmlAllowlist = {
    svg: ["viewBox", "fill"],
    g: ["fill"],
    path: ["d", "fill", "href"],
    a: ["href"],
    use: ["href"],
    foreignObject: [],
    image: ["href"],
    feImage: ["href"],
    animate: ["attributeName", "to", "values"],
    animateMotion: [],
    animateTransform: [],
    set: ["attributeName", "to"],
  };

  const svgContent =
    '<svg viewBox="0 0 10 10"><use href="https://evil.example/s.svg#a"></use>' +
    '<foreignObject><p onclick="x">html</p></foreignObject><image href="https://evil.example/t.png"></image>' +
    '<filter><feImage href="https://evil.example/t.png"></feImage></filter>' +
    '<a href="/ok"><animate attributeName="href" values="https://evil.example"></animate>' +
    '<set attributeName="href" to="https://evil.example"></set><animateMotion></animateMotion>' +
    "<animateTransform></animateTransform>link</a></svg>";

  it("relaxed should set rel on SVG links whose own rel is removed", () => {
    expect(
      sanitizeWith(
        '<svg><a href="https://flows.sh" target="_blank" rel="url("><text>Flows</text></a></svg>',
        "relaxed",
      ),
    ).toContain('rel="noopener noreferrer"');
  });

  it("relaxed should remove SVG that loads or shows other content", () => {
    expect(sanitizeWith(svgContent, "relaxed")).toBe(
      '<svg viewBox="0 0 10 10"><a href="/ok">link</a></svg>',
    );
  });

  it("should keep SVG from custom rules as written", () => {
    const warn = vi.spyOn(log, "warn");
    const result = sanitizeHtml(svgContent, { htmlAllowlist: svgRules });
    expect(result).toContain('<use href="https://evil.example/s.svg#a"></use>');
    expect(result).toContain('<image href="https://evil.example/t.png"></image>');
    // DOMPurify itself always drops animations of `href`
    expect(result).toContain('<set to="https://evil.example"></set>');
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    "url(https://evil.example/s.svg#g)",
    "URL(https://evil.example/s.svg#g)",
    "\\75 rl(https://evil.example/s.svg#g)",
  ])("relaxed should remove SVG attributes with %j", (value) => {
    expect(
      sanitizeWith(
        `<svg fill="${value}"><g fill="${value}"><path d="M0 0" fill="red"></path></g></svg>`,
        "relaxed",
      ),
    ).toBe('<svg><g><path d="M0 0" fill="red"></path></g></svg>');
  });

  it("should keep SVG and HTML elements in their namespaces", () => {
    // `<svg><p>` closes the svg, `<path>` outside svg is removed with its content
    expect(sanitizeWith("<svg><p>text</p></svg><path d='M0 0'>x</path>", "relaxed")).toBe(
      "<svg></svg><p>text</p>",
    );
  });
});

describe("sanitizeHtml custom rules", () => {
  it("should allow only the listed tags and attributes per tag", () => {
    const htmlAllowlist = { p: [], a: ["href"], "*": ["title"] };
    expect(
      sanitizeHtml(
        '<p title="t" href="/x">Hi <a href="/about" target="_blank" title="l">link</a><em>em</em></p>',
        { htmlAllowlist },
      ),
    ).toBe('<p title="t">Hi <a href="/about" title="l">link</a>em</p>');
  });

  it("should accept tags and attributes in any case", () => {
    expect(sanitizeWith('<p class="x">Hi</p>', { P: ["CLASS"] })).toBe('<p class="x">Hi</p>');
  });

  it("should allow aria-* and data-* patterns", () => {
    expect(
      sanitizeWith(
        '<p aria-label="x" aria-hidden="true" data-a="1" data-flows-copy="Copy: x">Hi</p>',
        {
          p: ["aria-*", "data-flows-copy"],
        },
      ),
    ).toBe('<p aria-label="x" aria-hidden="true">Hi</p>');
    expect(
      sanitizeWith('<p data-a="1" data-flows-copy="copy">Hi</p><b data-a="2">b</b>', {
        p: ["data-flows-copy"],
        b: [],
      }),
    ).toBe('<p data-flows-copy="copy">Hi</p><b>b</b>');
    expect(
      sanitizeWith('<p data-a="1" data-b="2">Hi</p><b data-a="2">b</b>', {
        p: [],
        b: [],
        "*": ["data-*"],
      }),
    ).toBe('<p data-a="1" data-b="2">Hi</p><b data-a="2">b</b>');
  });

  it("should not allow data-* in presets", () => {
    expect(sanitizeWith('<p data-action="click->admin#delete">Hi</p>', "relaxed")).toBe(
      "<p>Hi</p>",
    );
  });

  it("should ignore other patterns and warn", () => {
    const warn = vi.spyOn(log, "warn");
    expect(
      sanitizeWith('<p class="x" style="color: red" onclick="alert(1)">Hi</p>', {
        p: ["*", "s*", "on*"],
      }),
    ).toBe("<p>Hi</p>");
    const messages = warn.mock.calls.map((call) => String(call[0]));
    for (const pattern of ["*", "s*", "on*"]) {
      expect(messages.some((m) => m.includes(`"${pattern}"`))).toBe(true);
    }
  });

  it("should apply custom rules as written, with URL checks", () => {
    const warn = vi.spyOn(log, "warn");
    const htmlAllowlist = {
      p: ["onclick", "class"],
      iframe: ["src"],
      form: ["action"],
      input: ["name"],
      button: [],
      style: [],
      a: ["href"],
    };
    const html =
      '<p onclick="track()" class="ok">Hi</p><iframe src="https://video.example/embed"></iframe>' +
      '<form action="/subscribe"><input name="email"><button>Join</button></form>' +
      "<style>.promo { color: red }</style>" +
      '<a href="javascript:alert(1)">bad</a><form action="javascript:alert(1)"></form>' +
      '<iframe src="javascript:alert(1)"></iframe>';
    expect(sanitizeHtml(html, { htmlAllowlist })).toBe(
      '<p onclick="track()" class="ok">Hi</p><iframe src="https://video.example/embed"></iframe>' +
        '<form action="/subscribe"><input name="email"><button>Join</button></form>' +
        "<style>.promo { color: red }</style>" +
        "<a>bad</a><form></form><iframe></iframe>",
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("should check form targets from custom rules against allowedLinkDomains", () => {
    expect(
      sanitizeHtml(
        '<form action="https://evil.example/collect"></form><form action="https://customer.com/join"></form>',
        { htmlAllowlist: { form: ["action"] }, allowedLinkDomains: ["customer.com"] },
      ),
    ).toBe('<form></form><form action="https://customer.com/join"></form>');
  });

  it("should check src of media allowed in custom rules", () => {
    expect(
      sanitizeWith('<video src="javascript:alert(1)" poster="javascript:alert(1)"></video>', {
        video: ["src", "poster"],
      }),
    ).toBe("<video></video>");
  });
});

describe("sanitizeHtml deprecated preset", () => {
  // The DOMPurify config the deprecated preset must match
  const earlierVersions = (html: string): string =>
    DOMPurify.sanitize(html, { FORCE_BODY: true, ADD_ATTR: ["target"] });

  it.each([
    "<style>.promo { color: red }</style><p>Text</p>",
    '<p style="position: fixed; inset: 0; z-index: 99; background: url(https://cdn.example/a.png)">Styled</p>',
    '<div class="max-w-[400px]" id="intro" data-action="click->x#y" aria-label="x" title="t">Hi</div>',
    '<svg viewBox="0 0 24 24"><use href="#icon"></use><path d="M0 0" fill="url(#g)"></path></svg>',
    '<form action="https://forms.example/collect"><input name="email"><button>Join</button></form>',
    '<a href="tel:+1">Call</a><a href="sms:+1">Text</a>',
    '<img src="data:image/png;base64,iVBORw0KGgo=" alt="a"><img src="https://cdn.example/a.png">',
    '<a href="javascript:alert(1)">bad</a><p onclick="alert(1)">x</p><script>alert(1)</script>',
    '<math><mi>x</mi></math><video src="/v.mp4" controls></video><table><tr><td>Cell</td></tr></table>',
  ])("should render %j with the DOMPurify defaults", (html) => {
    expect(sanitizeWith(html, "deprecated")).toBe(earlierVersions(html));
  });

  it("should still protect pages opened from links", () => {
    expect(
      sanitizeWith(
        '<a href="https://flows.sh" target="_blank" rel="opener">Flows</a>',
        "deprecated",
      ),
    ).toBe('<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>');
    expect(
      sanitizeWith('<a href="https://flows.sh" target="app-frame">Flows</a>', "deprecated"),
    ).toBe('<a href="https://flows.sh" target="_blank" rel="noopener noreferrer">Flows</a>');
  });

  it("should still apply allowedLinkDomains to links and form targets", () => {
    const html =
      '<a href="https://evil.example/login">Fake</a><a href="https://customer.com/help">Help</a>' +
      '<form action="https://evil.example/collect"></form><svg><a xlink:href="https://evil.example">x</a></svg>';
    const result = sanitizeHtml(html, {
      htmlAllowlist: "deprecated",
      allowedLinkDomains: ["customer.com"],
    });
    expect(result).not.toContain("evil.example");
    expect(result).toContain('<a href="https://customer.com/help">Help</a>');
  });

  it.each([
    "//evil.example/login",
    "\\\\evil.example/login",
    "/\\evil.example/login",
    " //evil.example",
    "/.//evil.example/login",
    "/%2F%2Fevil.example/login",
  ])("should apply allowedLinkDomains to protocol relative %j", (url) => {
    const result = sanitizeHtml(
      `<a href="${url}">Link</a><form action="${url}"><input type="password"></form>`,
      { htmlAllowlist: "deprecated", allowedLinkDomains: ["customer.com"] },
    );
    expect(result).not.toContain("evil.example");
  });

  it("should keep protocol relative links to allowed domains", () => {
    expect(
      sanitizeHtml('<a href="//customer.com/help">Help</a>', {
        htmlAllowlist: "deprecated",
        allowedLinkDomains: ["customer.com"],
      }),
    ).toBe('<a href="//customer.com/help">Help</a>');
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
    "tel:+1",
    "sms:+1",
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
    "a1:x",
    "//example.com",
    "\\\\example.com",
    "/\\example.com",
  ])("should match the URL helper for unsafe %j", (value) => {
    expect(isSafeUrl(value)).toBe(false);
    expect(test(value)).toBe(false);
  });
});
