import { describe, expect, it } from "vitest";
import { auditPage, type Finding, looksLikeAddress, looksLikeHtml } from "./logic";
import type { RawPage } from "./page";

const goodPage: RawPage = {
  lang: "es",
  titles: ["Zapatillas para correr en Lima | Tienda Ejemplo"],
  metas: [
    { name: "description", property: "", content: "Compra zapatillas para correr con envío gratis en Lima. Cambios fáciles y pagos en cuotas sin intereses." },
    { name: "viewport", property: "", content: "width=device-width, initial-scale=1" },
    { name: "robots", property: "", content: "index, follow" },
    { name: "", property: "og:title", content: "Zapatillas para correr" },
    { name: "", property: "og:description", content: "Envío gratis en Lima" },
    { name: "", property: "og:image", content: "https://ejemplo.com/og.jpg" },
    { name: "", property: "og:url", content: "https://ejemplo.com/zapatillas" },
    { name: "twitter:card", property: "", content: "summary_large_image" },
  ],
  links: [
    { rel: ["canonical"], href: "https://ejemplo.com/zapatillas", hreflang: "" },
    { rel: ["alternate"], href: "https://ejemplo.com/zapatillas", hreflang: "es-PE" },
    { rel: ["alternate"], href: "https://ejemplo.com/en/sneakers", hreflang: "en" },
    { rel: ["alternate"], href: "https://ejemplo.com/zapatillas", hreflang: "x-default" },
  ],
  headings: [
    { level: 1, text: "Zapatillas para correr" },
    { level: 2, text: "Más vendidas" },
    { level: 3, text: "Asfalto" },
    { level: 2, text: "Preguntas" },
  ],
  images: [
    { src: "/a.jpg", alt: "Zapatilla azul" },
    { src: "/deco.svg", alt: "" },
  ],
  anchors: [
    { href: "/carrito", rel: [] },
    { href: "https://www.ejemplo.com/contacto", rel: [] },
    { href: "https://instagram.com/ejemplo", rel: ["nofollow"] },
    { href: "#arriba", rel: [] },
    { href: "mailto:hola@ejemplo.com", rel: [] },
  ],
  jsonLd: [
    JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Organization", name: "Tienda Ejemplo", url: "https://ejemplo.com/", logo: "https://ejemplo.com/logo.png" },
        { "@type": ["WebSite", "Thing"], name: "Tienda Ejemplo" },
      ],
    }),
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Zapatilla Ruta",
      image: "https://ejemplo.com/a.jpg",
      offers: { "@type": "Offer", price: "199.90", priceCurrency: "PEN", availability: "https://schema.org/InStock" },
    }),
  ],
};

const emptyPage: RawPage = { lang: null, titles: [], metas: [], links: [], headings: [], images: [], anchors: [], jsonLd: [] };

function byId(findings: Finding[]) {
  return Object.fromEntries(findings.map(({ id, ...rest }) => [id, rest]));
}

describe("auditPage", () => {
  it("passes a complete page", () => {
    const findings = auditPage(goodPage, "https://ejemplo.com/zapatillas", "2026-12-07");
    expect(findings.filter((finding) => finding.severity === "error" || finding.severity === "warning")).toEqual([]);
    expect(byId(findings)).toMatchObject({
      robotsGood: {},
      titleGood: { chars: 47, total: 600, text: "Zapatillas para correr en Lima | Tienda Ejemplo" },
      descriptionGood: { chars: 104, total: 920 },
      h1Good: { text: "Zapatillas para correr" },
      headingsGood: { count: 4 },
      canonicalGood: { text: "https://ejemplo.com/zapatillas" },
      openGraphGood: {},
      twitterGood: { text: "summary_large_image" },
      jsonLdGood: { count: 2, items: ["Organization", "Product"] },
      jsonLdOther: { severity: "info", items: ["WebSite", "Thing"] },
      langGood: { text: "es" },
      hreflangGood: { count: 3 },
      imagesGood: { count: 2 },
      links: { count: 2, total: 1 },
      viewportGood: {},
    });
  });

  it("lists everything an empty page is missing, errors first", () => {
    const findings = auditPage(emptyPage);
    expect(findings.map((finding) => [finding.id, finding.severity])).toEqual([
      ["titleMissing", "error"],
      ["descriptionMissing", "warning"],
      ["h1Missing", "warning"],
      ["canonicalMissing", "warning"],
      ["openGraphMissing", "warning"],
      ["langMissing", "warning"],
      ["linksNone", "warning"],
      ["viewportMissing", "warning"],
      ["robotsGood", "ok"],
      ["twitterMissing", "info"],
      ["jsonLdNone", "info"],
      ["hreflangNone", "info"],
      ["imagesNone", "info"],
    ]);
  });

  it("flags lengths, repeats and blocked indexing", () => {
    const page: RawPage = {
      ...emptyPage,
      titles: ["Una página con un título larguísimo que Google seguramente va a cortar en los resultados", "Otro"],
      metas: [
        { name: "description", property: "", content: "Muy corta." },
        { name: "description", property: "", content: "Otra." },
        { name: "robots", property: "", content: "noindex,nofollow" },
      ],
      headings: [
        { level: 1, text: "Uno" },
        { level: 1, text: "Dos" },
        { level: 3, text: "Tres" },
      ],
    };
    expect(byId(auditPage(page))).toMatchObject({
      robotsNoindex: { severity: "error" },
      robotsNofollow: { severity: "warning" },
      titleMany: { count: 2 },
      titleLong: { chars: 88, total: 600, text: "Una página con un título larguísimo que Google seguramente va ..." },
      descriptionMany: { count: 2 },
      descriptionShort: { chars: 10 },
      h1Many: { count: 2, examples: ["Uno", "Dos"] },
      headingSkip: { severity: "info", text: "H1", other: "H3" },
    });
    expect(byId(auditPage({ ...emptyPage, titles: ["Inicio"], headings: [{ level: 1, text: "" }] }))).toMatchObject({
      titleShort: { chars: 6, text: "Inicio" },
      h1Empty: {},
    });
  });

  it("measures the description in pixels and quotes where Google cuts it", () => {
    const description =
      "Compra zapatillas para correr de las mejores marcas con envío gratis a todo el Perú, cambios fáciles en treinta días y pagos en cuotas sin intereses con todas las tarjetas.";
    const page: RawPage = { ...emptyPage, metas: [{ name: "description", property: "", content: description }] };
    const finding = auditPage(page).find((item) => item.id === "descriptionLong");
    expect(finding).toMatchObject({ severity: "warning", chars: [...description].length, total: 920 });
    expect(finding?.pixels).toBeGreaterThan(920);
    expect(finding?.text).toMatch(/^…/);
    expect(description).toContain(finding?.text?.slice(1) ?? "-");
    expect(byId(auditPage({ ...emptyPage, metas: [{ name: "description", property: "", content: "Zapatillas para correr con envío gratis a todo el Perú y cambios fáciles." }] }))).toMatchObject({
      descriptionGood: { chars: 73 },
    });
  });

  it("checks canonical, hreflang and structured data", () => {
    const page: RawPage = {
      ...emptyPage,
      links: [
        { rel: ["canonical"], href: "https://ejemplo.com/otra", hreflang: "" },
        { rel: ["alternate"], href: "/en/", hreflang: "en-UK" },
        { rel: ["alternate"], href: "https://ejemplo.com/es/", hreflang: "es" },
      ],
      jsonLd: ['{"@type": "Product",}', "  ", "{"],
    };
    const findings = byId(auditPage(page, "ejemplo.com/pagina"));
    expect(findings).toMatchObject({
      canonicalOther: { severity: "info", text: "https://ejemplo.com/otra" },
      hreflangInvalid: { severity: "error", items: ["en-UK"], examples: ["en-UK → en-GB"] },
      hreflangRelative: { severity: "warning", count: 1 },
      hreflangNoSelf: { severity: "warning" },
      hreflangNoDefault: { severity: "info" },
    });
    expect(findings).not.toHaveProperty("jsonLdGood");
    expect(
      auditPage(page)
        .filter((finding) => finding.id === "jsonLdInvalid")
        .map((finding) => [finding.severity, finding.count, finding.json?.problem]),
    ).toEqual([
      ["error", 1, "trailingComma"],
      ["error", 3, "unclosed"],
    ]);
    expect(byId(auditPage({ ...emptyPage, links: [{ rel: ["canonical"], href: "/x", hreflang: "" }, { rel: ["canonical"], href: "/y", hreflang: "" }] }))).toMatchObject({
      canonicalMany: { severity: "error", count: 2 },
    });
    expect(byId(auditPage({ ...emptyPage, links: [{ rel: ["canonical"], href: "/x", hreflang: "" }] }))).toMatchObject({
      canonicalRelative: { text: "/x" },
    });
  });

  it("warns about language codes that look like countries", () => {
    const page: RawPage = {
      ...emptyPage,
      links: [
        { rel: ["alternate"], href: "https://ejemplo.com/br/", hreflang: "br" },
        { rel: ["alternate"], href: "https://ejemplo.com/es/", hreflang: "es" },
        { rel: ["alternate"], href: "https://ejemplo.com/zz/", hreflang: "zz" },
      ],
    };
    const findings = byId(auditPage(page));
    expect(findings).toMatchObject({
      hreflangInvalid: { count: 1, items: ["zz"] },
      hreflangLookalike: { severity: "warning", count: 1, items: ["br"], examples: ["br → pt-BR"] },
    });
    expect(findings.hreflangInvalid).not.toHaveProperty("examples");
    expect(findings).not.toHaveProperty("hreflangGood");
  });

  it("finds images without alt and partial Open Graph", () => {
    const page: RawPage = {
      ...emptyPage,
      images: [{ src: "data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAA", alt: null }, { src: "/b.jpg", alt: null }, { src: "/c.jpg", alt: "C" }],
      metas: [{ name: "", property: "og:title", content: "Hola" }],
    };
    expect(byId(auditPage(page))).toMatchObject({
      imagesNoAlt: { count: 2, total: 3, examples: ["data:image/png;base64,AA…", "/b.jpg"] },
      openGraphPartial: { count: 3, items: ["og:description", "og:image", "og:url"] },
    });
  });

  it("counts relative links as internal when it can't tell the site", () => {
    const page: RawPage = {
      ...emptyPage,
      anchors: [
        { href: "/a", rel: [] },
        { href: "otra.html", rel: [] },
        { href: "https://b.com/", rel: [] },
        { href: "//cdn.b.com/x", rel: [] },
      ],
    };
    expect(byId(auditPage(page))).toMatchObject({ links: { count: 2, total: 2 } });
  });
});

describe("input hints", () => {
  it("tells a URL from HTML", () => {
    expect(looksLikeAddress(" https://ejemplo.com/a ")).toBe(true);
    expect(looksLikeAddress("<html>")).toBe(false);
    expect(looksLikeHtml("<!DOCTYPE html>")).toBe(true);
    expect(looksLikeHtml("hola")).toBe(false);
  });
});
