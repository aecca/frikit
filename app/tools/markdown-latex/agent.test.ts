import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [mdTool] = agentTools("es", es);
const run = (input: Record<string, unknown>) => mdTool.run(input, new AbortController().signal);

describe("markdown-latex agent tools", () => {
  it("renders Markdown with KaTeX math to HTML fragments and standalone documents", () => {
    expect(mdTool.readOnly).toBe(true);
    const fragment = run({ markdown: "# Hola\n\nEnergia $E=mc^2$ y precio $5 o $10." }) as { html: string };
    expect(fragment.html).toContain("<h1>Hola</h1>");
    expect(fragment.html).toContain("<math");
    expect(fragment.html).not.toContain("katex-html");
    expect(fragment.html).toContain("precio $5 o $10.");

    const full = run({ markdown: "Texto", standalone: true, title: "Reporte" }) as { html: string };
    expect(full.html).toContain("<!doctype html>");
    expect(full.html).toContain("<title>Reporte</title>");
  });

  it("validates required markdown argument", () => {
    expect(run({})).toEqual({ error: "Pass the Markdown text in markdown, as a string." });
  });
});
