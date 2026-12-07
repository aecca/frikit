import { describe, expect, it } from "vitest";
import { buildPrintableHtml, documentTitle, insertSnippet, mathRegions, renderMarkdownLatex } from "./logic";

const formulas = (html: string) => [...html.matchAll(/<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/g)].map((match) => match[1]);

describe("markdown-latex logic", () => {
  it("renders headings, lists, tables, inline math, and display LaTeX with KaTeX", () => {
    const md = `# Título\n\nLa energía es $E = mc^2$ y cuesta \\$50.\n\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$\n\n| X | Y |\n|---|---|\n| 1 | 2 |\n`;
    const html = renderMarkdownLatex(md);
    expect(html).toContain("<h1>Título</h1>");
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="math-display"');
    expect(html).toContain("$50");
    expect(html).toContain("<table><thead><tr><th>X</th><th>Y</th></tr></thead>");
  });

  it("follows the pandoc rule for dollar signs", () => {
    expect(renderMarkdownLatex("Precio entre $5-$10 y otro de $20.")).toBe("<p>Precio entre $5-$10 y otro de $20.</p>");
    expect(renderMarkdownLatex("De $20,000 a $30,000.")).toBe("<p>De $20,000 a $30,000.</p>");
    expect(renderMarkdownLatex("Con espacios $ x $ no es fórmula.")).toBe("<p>Con espacios $ x $ no es fórmula.</p>");
    expect(formulas(renderMarkdownLatex("Sea $x$ y $y^2$."))).toEqual(["x", "y^2"]);
    expect(formulas(renderMarkdownLatex("Cuesta $x$2 soles."))).toEqual([]);
    expect(formulas(renderMarkdownLatex("Una fórmula $a +\nb$ en dos líneas."))).toEqual(["a +\nb"]);
    expect(formulas(renderMarkdownLatex("Sin cerrar $a\n\nb$ en otro párrafo."))).toEqual([]);
  });

  it("supports backslash delimiters and keeps code and escaped dollars literal", () => {
    const html = renderMarkdownLatex("En línea \\( a^2 + b^2 \\) y en bloque:\n\n\\[\n\\int_0^1 f(x)\\,dx\n\\]\n");
    expect(formulas(html)).toEqual(["a^2 + b^2", "\\int_0^1 f(x)\\,dx"]);
    expect(html).toContain('<div class="math-display"><span class="katex-display">');
    expect(renderMarkdownLatex("Cuesta \\$5 y `$x$` queda igual.")).toBe("<p>Cuesta $5 y <code>$x$</code> queda igual.</p>");
    expect(renderMarkdownLatex("```tex\n$x$ y \\(y\\)\n```")).toBe('<pre data-lang="tex"><code>$x$ y \\(y\\)</code></pre>');
    expect(renderMarkdownLatex("```\n$x$\n")).toBe("<pre><code>$x$</code></pre>");
    expect(formulas(renderMarkdownLatex("| A | B |\n|---|---|\n| $|x|$ | 2 |"))).toEqual(["|x|"]);
  });

  it("outputs MathML that works without KaTeX styles", () => {
    const html = renderMarkdownLatex("Energía $E = mc^2$\n\n$$\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$", "mathml");
    expect(html).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML">');
    expect(html).toContain('display="block"');
    expect(html).not.toContain("katex-html");
    expect(html).not.toContain("<link");
  });

  it("escapes HTML tags and strips unsafe javascript: links", () => {
    const html = renderMarkdownLatex(`<script>alert(1)</script> [click](javascript:alert(2)) [ok](https://frikit.app/?a=1&b=2)`);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://frikit.app/?a=1&amp;b=2"');
  });

  it("handles malformed LaTeX gracefully without throwing", () => {
    const html = renderMarkdownLatex("$$\\frac{1}{$$");
    expect(html).toContain("math-display");
  });

  it("finds math regions with their delimiters", () => {
    expect(mathRegions("a $x$ b \\(y\\) $$z$$").map(({ from, to, display }) => ({ from, to, display }))).toEqual([
      { from: 3, to: 4, display: false },
      { from: 10, to: 11, display: false },
      { from: 16, to: 17, display: true },
    ]);
  });

  it("inserts snippets inside or around math", () => {
    const fraction = { math: "\\frac{a}{b}", display: false };
    expect(insertSnippet("Texto normal.", 13, 13, fraction)).toEqual({ text: "Texto normal.$\\frac{a}{b}$", caret: 26 });
    expect(insertSnippet("Sea $x+y$ fin", 7, 7, fraction).text).toBe("Sea $x+\\frac{a}{b}y$ fin");
    expect(insertSnippet("Valor 2", 6, 6, fraction).text).toBe("Valor $\\frac{a}{b}$ 2");
    expect(formulas(renderMarkdownLatex(insertSnippet("Texto normal.\n", 14, 14, fraction).text))).toEqual(["\\frac{a}{b}"]);
    expect(insertSnippet("Uno dos", 3, 3, { math: "\\int", display: true })).toEqual({ text: "Uno\n\n$$\n\\int\n$$\n\ndos", caret: 15 });
    expect(insertSnippet("Uno\n", 4, 4, { math: "\\int", display: true }).text).toBe("Uno\n\n$$\n\\int\n$$\n");
    expect(insertSnippet("Sea $x$ fin", 5, 5, { block: "| A |\n|---|" }).text).toBe("Sea $x$\n\n| A |\n|---|\n\nfin");
    expect(insertSnippet("$$\nx = \n$$", 7, 7, { math: "\\sum", display: true }).text).toBe("$$\nx = \\sum\n$$");
  });

  it("takes the title from the first heading", () => {
    expect(documentTitle("Intro\n\n## La **regla** $x$ de [Bayes](https://x.y)\n# Otro")).toBe("La regla x de Bayes");
    expect(documentTitle("Sin títulos")).toBeNull();
  });

  it("builds a complete printable HTML document", () => {
    const doc = buildPrintableHtml("Apuntes <1>", "<p>Hola</p>", "pt", ".katex{color:red}");
    expect(doc).toContain('<html lang="pt">');
    expect(doc).toContain("<title>Apuntes &lt;1&gt;</title>");
    expect(doc).toContain("<p>Hola</p>");
    expect(doc).toContain(".katex{color:red}");
    expect(doc).not.toMatch(/<link|<script|https?:\/\//);
  });
});
