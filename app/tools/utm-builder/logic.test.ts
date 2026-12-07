import { describe, expect, it } from "vitest";
import { buildUtmLinks, buildUtmUrl, cleanValue, parseBase, type UtmValues } from "./logic";

const values: UtmValues = { source: "Newsletter", medium: "email", campaign: "Rebajas de verano", term: "", content: "" };

describe("buildUtmUrl", () => {
  it("adds the filled parameters in a fixed order", () => {
    expect(buildUtmUrl("https://ejemplo.com/oferta", values, true)).toBe(
      "https://ejemplo.com/oferta?utm_source=newsletter&utm_medium=email&utm_campaign=rebajas_de_verano",
    );
  });

  it("encodes values as they are when they are not cleaned", () => {
    expect(buildUtmUrl("https://ejemplo.com/", { ...values, campaign: "Rebajas & más" }, false)).toBe(
      "https://ejemplo.com/?utm_source=Newsletter&utm_medium=email&utm_campaign=Rebajas%20%26%20m%C3%A1s",
    );
  });

  it("keeps the query the link already had and puts the fragment at the end", () => {
    expect(buildUtmUrl("https://ejemplo.com/p?id=7&color=azul,rojo#tallas", values, true)).toBe(
      "https://ejemplo.com/p?id=7&color=azul,rojo&utm_source=newsletter&utm_medium=email&utm_campaign=rebajas_de_verano#tallas",
    );
  });

  it("replaces UTM parameters the link already had", () => {
    expect(
      buildUtmUrl("https://ejemplo.com/?UTM_Source=old&utm_term=viejo&ref=x", { ...values, medium: "", campaign: "" }, true),
    ).toBe("https://ejemplo.com/?ref=x&utm_source=newsletter");
  });

  it("adds https:// when the link has no protocol", () => {
    expect(buildUtmUrl("ejemplo.com/oferta", values, true)).toMatch(/^https:\/\/ejemplo\.com\/oferta\?utm_source=/);
  });

  it("rejects text that is not a web link", () => {
    expect(buildUtmUrl("hola mundo", values, true)).toBeNull();
    expect(buildUtmUrl("mailto:ana@ejemplo.com", values, true)).toBeNull();
    expect(buildUtmUrl("localhost", values, true)).toBeNull();
  });
});

describe("buildUtmLinks", () => {
  it("builds one link per line and marks the lines that are not links", () => {
    expect(buildUtmLinks("https://a.com\n\nnada aquí\nb.com/x", { ...values, medium: "", campaign: "" }, true)).toEqual([
      { line: 1, base: "https://a.com", url: "https://a.com/?utm_source=newsletter" },
      { line: 3, base: "nada aquí", url: null },
      { line: 4, base: "b.com/x", url: "https://b.com/x?utm_source=newsletter" },
    ]);
  });
});

describe("cleanValue and parseBase", () => {
  it("lowercases and joins words with underscores", () => {
    expect(cleanValue("  Black Friday  2026 ")).toBe("black_friday_2026");
  });

  it("reads links with or without protocol", () => {
    expect(parseBase("//ejemplo.com/a")?.href).toBe("https://ejemplo.com/a");
    expect(parseBase("http://ejemplo.com")?.href).toBe("http://ejemplo.com/");
    expect(parseBase("")).toBeNull();
  });
});
