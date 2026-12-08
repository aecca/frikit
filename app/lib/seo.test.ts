import { describe, expect, it } from "vitest";
import { allMessages } from "~/i18n/all.server";
import { hubCopy } from "./hub-copy/index.server";
import { langs } from "./paths";
import { toolAlternates, tools } from "./registry";
import { descriptionLimit, metaDescription, pageMeta, siteUrl, titleLimit, toolTitle } from "./seo.server";
import { categories } from "./types";

describe("search snippets", () => {
  it("fit titles and descriptions of tools, categories and home within search limits", () => {
    for (const lang of langs) {
      const t = allMessages[lang].app;
      for (const tool of tools) {
        const texts = allMessages[lang].tools[tool.id];
        expect(toolTitle(lang, texts.name).length, `${lang} ${tool.id}`).toBeLessThanOrEqual(titleLimit);
        expect(metaDescription(lang, texts.description).length, `${lang} ${tool.id}`).toBeLessThanOrEqual(descriptionLimit);
      }
      for (const category of categories) {
        expect(metaDescription(lang, t.categoryDescriptions[category]).length, `${lang} ${category}`).toBeLessThanOrEqual(
          descriptionLimit,
        );
      }
      expect(hubCopy[lang].home.title.length).toBeLessThanOrEqual(titleLimit);
      expect(hubCopy[lang].home.description.length).toBeLessThanOrEqual(descriptionLimit);
    }
  });

  it("say what people search for in tool titles", () => {
    expect(toolTitle("es", "Unir PDF")).toBe("Unir PDF online gratis · frikit");
    expect(toolTitle("pt", "Juntar PDF")).toBe("Juntar PDF online grátis · frikit");
    expect(toolTitle("en", "Merge PDF")).toBe("Merge PDF online for free · frikit");
    expect(toolTitle("es", "Validar NIT y calcular dígito de verificación")).toBe(
      "Validar NIT y calcular dígito de verificación · frikit",
    );
  });
});

describe("page meta", () => {
  const tool = tools[0];
  const meta = pageMeta({ lang: "pt", title: "x", description: "y", alternates: toolAlternates(tool) });
  const links = meta.filter((item) => "rel" in item && item.rel === "alternate") as { hrefLang: string; href: string }[];

  it("matches the page language in hreflang and keeps a generic fallback", () => {
    expect(links.map((link) => link.hrefLang)).toEqual(["es", "pt-BR", "pt", "en", "x-default"]);
    expect(links.find((link) => link.hrefLang === "pt-BR")?.href).toBe(links.find((link) => link.hrefLang === "pt")?.href);
    expect(links.find((link) => link.hrefLang === "x-default")?.href).toBe(links.find((link) => link.hrefLang === "es")?.href);
  });

  it("uses locales social networks know", () => {
    const locales = meta.filter((item) => "property" in item && String(item.property).startsWith("og:locale"));
    expect(locales.map((item) => ("content" in item ? item.content : ""))).toEqual(["pt_BR", "es_LA", "en_US"]);
  });

  it("only points to the languages a page exists in", () => {
    const partial = pageMeta({ lang: "en", title: "x", description: "y", alternates: { es: "/igv-peru", en: "/en/igv-peru" } });
    const partialLinks = partial.filter((item) => "rel" in item && item.rel === "alternate") as { hrefLang: string; href: string }[];
    expect(partialLinks.map((link) => [link.hrefLang, link.href])).toEqual([
      ["es", `${siteUrl}/igv-peru`],
      ["en", `${siteUrl}/en/igv-peru`],
      ["x-default", `${siteUrl}/igv-peru`],
    ]);
    const locales = partial.filter((item) => "property" in item && String(item.property).startsWith("og:locale"));
    expect(locales.map((item) => ("content" in item ? item.content : ""))).toEqual(["en_US", "es_LA"]);
    expect(() => pageMeta({ lang: "pt", title: "x", description: "y", alternates: { es: "/igv-peru" } })).toThrow();
  });
});
