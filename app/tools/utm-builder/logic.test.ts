import { describe, expect, it } from "vitest";
import { buildUtmLinks, buildUtmUrl, cleanValue, emptyValues, missingFields, type UtmValues } from "./logic";

const values: UtmValues = { ...emptyValues, source: "Newsletter", medium: "email", campaign: "Rebajas de verano" };

describe("buildUtmUrl", () => {
  it("adds the filled parameters in a fixed order", () => {
    expect(buildUtmUrl("https://ejemplo.com/oferta", values, true)).toBe(
      "https://ejemplo.com/oferta?utm_source=newsletter&utm_medium=email&utm_campaign=rebajas_de_verano",
    );
  });

  it("adds utm_id last and keeps it as written", () => {
    expect(buildUtmUrl("https://ejemplo.com/", { ...values, content: "Banner Azul", id: " Camp 7A " }, true)).toBe(
      "https://ejemplo.com/?utm_source=newsletter&utm_medium=email&utm_campaign=rebajas_de_verano&utm_content=banner_azul&utm_id=Camp%207A",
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
      buildUtmUrl("https://ejemplo.com/?UTM_Source=old&utm_term=viejo&utm_id=9&ref=x", { ...values, medium: "", campaign: "" }, true),
    ).toBe("https://ejemplo.com/?ref=x&utm_source=newsletter");
  });

  it("adds https:// when the link has no protocol, also with a port", () => {
    expect(buildUtmUrl("ejemplo.com/oferta", values, true)).toMatch(/^https:\/\/ejemplo\.com\/oferta\?utm_source=/);
    expect(buildUtmUrl("//ejemplo.com/a", values, true)).toMatch(/^https:\/\/ejemplo\.com\/a\?/);
    expect(buildUtmUrl("ejemplo.com:8080/a", values, true)).toMatch(/^https:\/\/ejemplo\.com:8080\/a\?/);
  });

  it("rejects text that is not a web link", () => {
    expect(buildUtmUrl("hola mundo", values, true)).toBeNull();
    expect(buildUtmUrl("mailto:ana@ejemplo.com", values, true)).toBeNull();
    expect(buildUtmUrl("localhost", values, true)).toBeNull();
    expect(buildUtmUrl("/oferta", values, true)).toBeNull();
  });
});

describe("buildUtmLinks", () => {
  it("builds one link per line and marks the lines that are not links", () => {
    expect(buildUtmLinks("https://a.com\n\nnada aquí\nb.com/x", { ...values, medium: "", campaign: "" }, true)).toEqual([
      { line: 1, base: "https://a.com", url: "https://a.com/?utm_source=newsletter", shown: "https://a.com/?utm_source=newsletter" },
      { line: 3, base: "nada aquí", url: null, shown: null },
      { line: 4, base: "b.com/x", url: "https://b.com/x?utm_source=newsletter", shown: "https://b.com/x?utm_source=newsletter" },
    ]);
  });

  it("shows international links the way people write them and copies them encoded", () => {
    const [link] = buildUtmLinks("niño.pe/categoría", { ...values, campaign: "Año Nuevo" }, true);
    expect(link.url).toBe("https://xn--nio-8ma.pe/categor%C3%ADa?utm_source=newsletter&utm_medium=email&utm_campaign=a%C3%B1o_nuevo");
    expect(link.shown).toBe("https://niño.pe/categoría?utm_source=newsletter&utm_medium=email&utm_campaign=año_nuevo");
  });
});

describe("missingFields", () => {
  it("names the fields GA4 would show as (not set)", () => {
    expect(missingFields(values)).toEqual([]);
    expect(missingFields({ ...values, medium: " " })).toEqual(["medium"]);
    expect(missingFields({ ...emptyValues, source: "google" })).toEqual(["medium", "campaign"]);
  });
});

describe("cleanValue", () => {
  it("lowercases and joins words with underscores", () => {
    expect(cleanValue("  Black Friday  2026 ")).toBe("black_friday_2026");
  });
});
