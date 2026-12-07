import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";
import { breadcrumbOf, buildSeoHeadHtml, emptyInput, importTarget, readImport, robotsOf } from "./logic";

const page = {
  finalUrl: "https://www.ejemplo.com/zapatillas/",
  status: 200,
  seo: {
    title: "Zapatillas para correr | Ejemplo",
    description: "",
    canonical: "/zapatillas",
    robots: "noindex",
    ogTitle: "Zapatillas",
    ogDescription: "Envío gratis en Lima",
    ogImage: "/og/zapatillas.jpg",
    ogSiteName: "Ejemplo",
    twitterCard: "summary",
  },
};

describe("breadcrumbOf", () => {
  it("shows the address like Google, readable and without the query", () => {
    expect(breadcrumbOf("https://www.ejemplo.com/zapatillas/running?color=azul")).toEqual({
      host: "ejemplo.com",
      trail: "https://www.ejemplo.com › zapatillas › running",
    });
    expect(breadcrumbOf("niño.pe/categoría/año%20nuevo")).toEqual({ host: "niño.pe", trail: "https://niño.pe › categoría › año%20nuevo" });
    expect(breadcrumbOf("mi pagina")).toBeNull();
    expect(breadcrumbOf("")).toBeNull();
  });
});

describe("robotsOf", () => {
  it("reads every robots combination", () => {
    expect(robotsOf("")).toBe("index, follow");
    expect(robotsOf("noindex")).toBe("noindex, follow");
    expect(robotsOf("index,nofollow")).toBe("index, nofollow");
    expect(robotsOf("NONE")).toBe("noindex, nofollow");
  });
});

describe("import", () => {
  it("checks the address before asking the server", () => {
    expect(importTarget("ejemplo.com/a")).toEqual({ href: "https://ejemplo.com/a" });
    expect(importTarget("ejemplo .com")).toEqual({ problem: "invalid" });
    expect(importTarget("localhost:3000")).toEqual({ problem: "invalid" });
    expect(importTarget(`ejemplo.com/${"a".repeat(500)}`)).toEqual({ problem: "tooLong" });
  });

  it("replaces the form with what the page has, with full addresses", () => {
    expect(readImport(200, page)).toEqual({
      input: {
        title: "Zapatillas para correr | Ejemplo",
        description: "Envío gratis en Lima",
        url: "https://www.ejemplo.com/zapatillas",
        siteName: "Ejemplo",
        imageUrl: "https://www.ejemplo.com/og/zapatillas.jpg",
        twitterCard: "summary",
        robots: "noindex, follow",
      },
    });
    expect(readImport(200, { finalUrl: "https://ejemplo.com/b", status: 200, seo: { title: "B" } })).toEqual({
      input: { ...emptyInput, title: "B", url: "https://ejemplo.com/b" },
    });
  });

  it("turns every failure into a reason a person can act on", () => {
    expect(readImport(400, { error: "Only public HTTP/HTTPS hosts are allowed" })).toEqual({ problem: "private" });
    expect(readImport(502, { error: "Could not reach target host" })).toEqual({ problem: "unreachable" });
    expect(readImport(200, null)).toEqual({ problem: "unavailable" });
    expect(readImport(404, null)).toEqual({ problem: "unavailable" });
    expect(readImport(500, { error: "x" })).toEqual({ problem: "unavailable" });
    expect(readImport(200, { ...page, status: 0 })).toEqual({ problem: "redirects" });
    expect(readImport(200, { ...page, status: 404 })).toEqual({ problem: "notFound" });
    expect(readImport(200, { ...page, status: 403 })).toEqual({ problem: "refused", status: 403 });
    expect(readImport(200, { finalUrl: "https://ejemplo.com/", status: 200, seo: { title: "", description: "", ogImage: "" } })).toEqual({ problem: "empty" });
  });

  it("has a message for every problem in every language", () => {
    const problems = ["invalid", "tooLong", "private", "unreachable", "redirects", "notFound", "empty", "offline", "unavailable"] as const;
    for (const problem of problems) expect(es.tools["seo-preview"].ui.importProblems[problem]).toMatch(/\S/);
    expect(es.tools["seo-preview"].ui.importRefused(403)).toContain("403");
  });
});

describe("buildSeoHeadHtml", () => {
  it("escapes the text and writes full, readable addresses", () => {
    const html = buildSeoHeadHtml({
      title: 'Zapatillas "Ruta" & Trail',
      description: "Envío  gratis\nen Lima.",
      url: "niño.pe/zapatillas",
      siteName: "Niño",
      imageUrl: "niño.pe/og.jpg",
      twitterCard: "summary_large_image",
      robots: "noindex, nofollow",
    });
    expect(html).toContain('<title>Zapatillas "Ruta" &amp; Trail</title>');
    expect(html).toContain('<meta name="description" content="Envío gratis en Lima." />');
    expect(html).toContain('<link rel="canonical" href="https://niño.pe/zapatillas" />');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain('property="og:title" content="Zapatillas &quot;Ruta&quot; &amp; Trail"');
    expect(html).toContain('<meta property="og:image" content="https://niño.pe/og.jpg" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it("leaves out addresses that aren't web addresses", () => {
    const html = buildSeoHeadHtml({ ...emptyInput, title: "Hola", url: "/zapatillas", imageUrl: "/og.jpg" });
    expect(html).not.toContain("canonical");
    expect(html).not.toContain("og:url");
    expect(html).not.toContain("og:image");
    expect(html).not.toContain("robots");
  });
});

describe("generate_seo_meta", () => {
  const [tool] = agentTools("es", es);
  const signal = new AbortController().signal;

  it("measures with Google's desktop widths and shows where it cuts", () => {
    const result = tool.run(
      {
        title: "Zapatillas Nike Air Max para mujer y hombre | Envío gratis a todo el Perú",
        description: "Compra zapatillas para correr con envío gratis en Lima. Cambios fáciles y pagos en cuotas sin intereses.",
        url: "ejemplo.com/zapatillas",
      },
      signal,
    );
    expect(result).toMatchObject({
      title: { chars: 73, limit: 600, status: "long", shown: "Zapatillas Nike Air Max para mujer y hombre | Envío gratis a todo ..." },
      description: { chars: 104, limit: 920, status: "good" },
    });
    expect((result as { html: string }).html).toContain('href="https://ejemplo.com/zapatillas"');
  });

  it("asks for full addresses", () => {
    expect(tool.run({ title: "a", description: "b", url: "mi pagina" }, signal)).toEqual({ error: "Pass url as a full web address, like https://example.com/page." });
    expect(tool.run({ title: "a", description: "b", url: "ejemplo.com", image_url: "/og.jpg" }, signal)).toEqual({
      error: "Pass image_url as a full web address, like https://example.com/image.jpg.",
    });
  });
});
