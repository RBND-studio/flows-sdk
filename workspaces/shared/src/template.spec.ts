import { describe, expect, it } from "vitest";
import { template } from "./template";

const markup = `<a href="https://evil.example/verify">Verify</a> <img src="x"> & 'quotes'`;

describe("template", () => {
  it("should replace properties and fall back to default values", () => {
    expect(
      template("Hi {{ name }}, {{ age }}, {{ missing | friend }}{{ none }}!", {
        name: "Ann",
        age: 30,
      }),
    ).toBe("Hi Ann, 30, friend!");
  });

  it("should insert property values as they are by default", () => {
    expect(template("Welcome to {{company}}!", { company: markup })).toBe(`Welcome to ${markup}!`);
  });

  it("should escape property values in html mode", () => {
    expect(template("<p>Welcome to {{company}}!</p>", { company: markup }, { html: true })).toBe(
      "<p>Welcome to &lt;a href=&quot;https://evil.example/verify&quot;&gt;Verify&lt;/a&gt; &lt;img src=&quot;x&quot;&gt; &amp; &#39;quotes&#39;!</p>",
    );
  });

  it("should escape property values inside attributes in html mode", () => {
    expect(
      template(
        '<a href="https://example.com/?id={{id}}">Open</a>',
        { id: '1" onclick="x' },
        { html: true },
      ),
    ).toBe('<a href="https://example.com/?id=1&quot; onclick=&quot;x">Open</a>');
  });

  it("should keep the author's default value as html in html mode", () => {
    expect(template("Hi {{ name | <b>friend</b> }}", {}, { html: true })).toBe("Hi <b>friend</b>");
  });
});
