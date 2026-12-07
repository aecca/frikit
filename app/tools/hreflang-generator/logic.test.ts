import { describe, expect, it } from "vitest";
import { alternatesOf, checkRows, checkUrl, codeName, displayName, htmlTags, linkHeader, outputsOf, sitemapXml } from "./logic";

const alternates = [
  { code: "es-PE", url: "https://ejemplo.com/pe/" },
  { code: "en", url: "https://ejemplo.com/en/?a=1&b=2" },
  { code: "x-default", url: "https://ejemplo.com/pe/" },
];

describe("checkUrl", () => {
  it("accepts full web addresses only", () => {
    expect(checkUrl(" https://Ejemplo.com/pe ")).toEqual({ ok: true, url: "https://ejemplo.com/pe" });
    expect(checkUrl("")).toEqual({ ok: false, problem: "empty" });
    expect(checkUrl("ejemplo.com/pe/")).toEqual({ ok: false, problem: "invalid" });
    expect(checkUrl("/pe/")).toEqual({ ok: false, problem: "invalid" });
    expect(checkUrl("ftp://ejemplo.com/")).toEqual({ ok: false, problem: "invalid" });
  });
});

describe("checkRows", () => {
  it("checks the code and the address of each row", () => {
    const [complete, blank, wrong] = checkRows([
      { code: " es_pe ", url: "https://ejemplo.com/pe/" },
      { code: "", url: " " },
      { code: "en-UK", url: "ejemplo.com" },
    ]);
    expect(complete).toEqual({
      blank: false,
      code: { valid: true, code: "es-PE" },
      url: { ok: true, url: "https://ejemplo.com/pe/" },
      duplicate: false,
    });
    expect(blank.blank).toBe(true);
    expect(wrong.code).toEqual({ valid: false, problem: "region", suggestion: "en-GB" });
    expect(wrong.url).toEqual({ ok: false, problem: "invalid" });
  });

  it("marks a code that is already in an earlier row, whatever its case", () => {
    const checks = checkRows([
      { code: "es", url: "" },
      { code: "ES", url: "https://ejemplo.com/otra/" },
      { code: "", url: "https://ejemplo.com/" },
      { code: "", url: "https://ejemplo.com/x/" },
    ]);
    expect(checks.map((check) => check.duplicate)).toEqual([false, true, false, false]);
  });

  it("passes on the hint when a language looks like a country", () => {
    expect(checkRows([{ code: "br", url: "https://ejemplo.com/br/" }])[0].code).toEqual({
      valid: true,
      code: "br",
      lookalike: { region: "BR", code: "pt-BR" },
    });
  });
});

describe("alternatesOf", () => {
  it("keeps the rows without problems in order and puts x-default last", () => {
    const checks = checkRows([
      { code: "x-default", url: "https://ejemplo.com/" },
      { code: "es", url: "https://ejemplo.com/es/" },
      { code: "jp", url: "https://ejemplo.com/jp/" },
      { code: "es", url: "https://ejemplo.com/otra/" },
      { code: "pt", url: "" },
    ]);
    expect(alternatesOf(checks)).toEqual([
      { code: "es", url: "https://ejemplo.com/es/" },
      { code: "x-default", url: "https://ejemplo.com/" },
    ]);
  });
});

describe("outputs", () => {
  it("writes link tags with escaped addresses", () => {
    expect(htmlTags(alternates)).toBe(
      [
        '<link rel="alternate" hreflang="es-PE" href="https://ejemplo.com/pe/" />',
        '<link rel="alternate" hreflang="en" href="https://ejemplo.com/en/?a=1&amp;b=2" />',
        '<link rel="alternate" hreflang="x-default" href="https://ejemplo.com/pe/" />',
      ].join("\n"),
    );
  });

  it("writes one sitemap entry per distinct page, each listing every version", () => {
    const xml = sitemapXml(alternates);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml.match(/<xhtml:link /g)).toHaveLength(6);
    expect(xml).toContain("<loc>https://ejemplo.com/en/?a=1&amp;b=2</loc>");
  });

  it("writes one Link header with every version", () => {
    expect(linkHeader(alternates.slice(0, 2))).toBe(
      'Link: <https://ejemplo.com/pe/>; rel="alternate"; hreflang="es-PE", <https://ejemplo.com/en/?a=1&b=2>; rel="alternate"; hreflang="en"',
    );
  });

  it("gives nothing when there are no versions", () => {
    expect(outputsOf([])).toBeNull();
    expect(outputsOf(alternates)).toMatchObject({ html: htmlTags(alternates) });
  });
});

describe("names", () => {
  it("names codes in the page language", () => {
    expect(codeName("es-PE", "es")).toBe("Español (Perú)");
    expect(codeName("pt-BR", "en")).toBe("Portuguese (Brazil)");
    expect(displayName("BR", "pt", "region")).toBe("Brasil");
  });
});
