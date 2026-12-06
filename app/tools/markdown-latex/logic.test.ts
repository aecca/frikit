import { describe, expect, it } from "vitest";
import { buildPrintableHtml, renderMarkdownLatex } from "./logic";

describe("markdown-latex logic", () => {
  it("renders headings, lists, tables, inline math, and display LaTeX with KaTeX", () => {
    const md = `# Título\n\nLa energía es $E = mc^2$ y cuesta \\$50.\n\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$\n\n| X | Y |\n|---|---|\n| 1 | 2 |\n`;
    const html = renderMarkdownLatex(md);
    expect(html).toContain("<h1>Título</h1>");
    expect(html).toContain("class=\"katex\"");
    expect(html).toContain("class=\"math-display\"");
    expect(html).toContain("$50");
    expect(html).toContain("<table><thead><tr><th>X</th><th>Y</th></tr></thead>");
  });

  it("escapes HTML tags and strips unsafe javascript: links", () => {
    const html = renderMarkdownLatex(`<script>alert(1)</script> [click](javascript:alert(2)) [ok](https://frikit.app)`);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://frikit.app"');
  });

  it("handles malformed LaTeX gracefully without throwing", () => {
    const html = renderMarkdownLatex("$$\\frac{1}{$$");
    expect(html).toContain("math-display");
  });

  it("builds a complete printable HTML document", () => {
    const doc = buildPrintableHtml("Apuntes <1>", "<p>Hola</p>");
    expect(doc).toContain("<title>Apuntes &lt;1&gt;</title>");
    expect(doc).toContain("<p>Hola</p>");
  });
});
