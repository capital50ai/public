import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/lib/markdown";

describe("renderMarkdown", () => {
  it("renders headings, lists, tables and inline marks", () => {
    const { html, headings } = renderMarkdown("## What is it?\n\nA **plain** answer with *style* and a [link](/blog/x).\n\n- one\n- two\n\n| A | B |\n|---|---|\n| 1 | 2 |");
    expect(html).toContain('<h2 id="what-is-it">What is it?</h2>');
    expect(html).toContain('<p>A <strong>plain</strong> answer with <em>style</em> and a <a href="/blog/x">link</a>.</p>');
    expect(html).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(html).toContain("<thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody>");
    expect(headings).toEqual([{ level: 2, text: "What is it?", id: "what-is-it" }]);
  });
  it("never lets HTML or script links through", () => {
    const { html } = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror="y">');
    expect(html).not.toMatch(/<script|<img|href="javascript/);
    expect(html).toContain("&lt;script&gt;");
  });
  it("collects question headings and their first answer for FAQ data", () => {
    const { faq } = renderMarkdown("## Can I lose money?\n\nYes. **Every** strategy can fall.\n\nMore detail.\n\n## Fees\n\nText");
    expect(faq).toEqual([{ q: "Can I lose money?", a: "Yes. Every strategy can fall." }]);
  });
  it("marks external links", () => {
    expect(renderMarkdown("[SECP](https://www.secp.gov.pk)").html).toContain('href="https://www.secp.gov.pk" target="_blank" rel="noopener"');
  });
});
