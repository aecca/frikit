import { describe, expect, it } from "vitest";
import { type PageDocument, type PageElement, readPage } from "./page";

function element(tagName: string, attributes: Record<string, string> = {}, textContent: string | null = null): PageElement {
  return { tagName, textContent, getAttribute: (name) => attributes[name] ?? null };
}

function fakeDocument(root: PageElement, elements: PageElement[]): PageDocument {
  return {
    documentElement: root,
    getElementsByTagName: (name) => (name === "*" ? elements : elements.filter((item) => item.tagName.toLowerCase() === name)),
  };
}

describe("readPage", () => {
  it("collects what the audit needs from the document", () => {
    const doc = fakeDocument(element("HTML", { lang: " es-PE " }), [
      element("TITLE", {}, "  Hola \n mundo "),
      element("title", {}, "Icono SVG"),
      element("META", { name: "Description", content: " Una  descripción " }),
      element("META", { property: "OG:Title", content: "Hola" }),
      element("LINK", { rel: "Canonical", href: " https://ejemplo.com/ " }),
      element("LINK", { rel: "alternate", hreflang: "en", href: "https://ejemplo.com/en/" }),
      element("H1", {}, " Hola "),
      element("H3", {}, "Detalle"),
      element("IMG", { src: "/a.png" }),
      element("IMG", { src: "/b.png", alt: "" }),
      element("A", { href: "/contacto", rel: "NoFollow noopener" }),
      element("SCRIPT", { type: "application/ld+json" }, '{"@type":"Thing"}'),
      element("SCRIPT", { type: "module" }, "console.log(1)"),
    ]);
    expect(readPage(doc)).toEqual({
      lang: "es-PE",
      titles: ["Hola mundo"],
      metas: [
        { name: "description", property: "", content: "Una descripción" },
        { name: "", property: "og:title", content: "Hola" },
      ],
      links: [
        { rel: ["canonical"], href: "https://ejemplo.com/", hreflang: "" },
        { rel: ["alternate"], href: "https://ejemplo.com/en/", hreflang: "en" },
      ],
      headings: [
        { level: 1, text: "Hola" },
        { level: 3, text: "Detalle" },
      ],
      images: [
        { src: "/a.png", alt: null },
        { src: "/b.png", alt: "" },
      ],
      anchors: [{ href: "/contacto", rel: ["nofollow", "noopener"] }],
      jsonLd: ['{"@type":"Thing"}'],
    });
  });

  it("reads a page without lang", () => {
    expect(readPage(fakeDocument(element("HTML"), [])).lang).toBeNull();
  });
});
