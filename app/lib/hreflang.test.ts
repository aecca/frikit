import { describe, expect, it } from "vitest";
import { readHreflang } from "./hreflang";

describe("readHreflang", () => {
  it("accepts a language alone or with a country, and writes them the usual way", () => {
    expect(readHreflang("es")).toEqual({ valid: true, code: "es" });
    expect(readHreflang(" ES-pe ")).toEqual({ valid: true, code: "es-PE" });
    expect(readHreflang("pt_br")).toEqual({ valid: true, code: "pt-BR" });
    expect(readHreflang("zh-hant-tw")).toEqual({ valid: true, code: "zh-Hant-TW" });
  });

  it("accepts x-default in any case", () => {
    expect(readHreflang("X-Default")).toEqual({ valid: true, code: "x-default" });
  });

  it("explains codes that are not ISO 639-1 languages and suggests the right one", () => {
    expect(readHreflang("jp")).toEqual({ valid: false, problem: "language", suggestion: "ja" });
    expect(readHreflang("jp-JP")).toEqual({ valid: false, problem: "language", suggestion: "ja-JP" });
    expect(readHreflang("mx")).toEqual({ valid: false, problem: "language", suggestion: "es-MX" });
    expect(readHreflang("spa")).toEqual({ valid: false, problem: "language", suggestion: "es" });
    expect(readHreflang("qq")).toEqual({ valid: false, problem: "language" });
  });

  it("explains countries that are not ISO 3166-1", () => {
    expect(readHreflang("en-UK")).toEqual({ valid: false, problem: "region", suggestion: "en-GB" });
    expect(readHreflang("es-EU")).toEqual({ valid: false, problem: "region" });
    expect(readHreflang("es-PERU")).toEqual({ valid: false, problem: "region" });
  });

  it("rejects number regions like 419, which Google does not take", () => {
    expect(readHreflang("es-419")).toEqual({ valid: false, problem: "numericRegion", suggestion: "es" });
  });

  it("rejects anything that is not a code", () => {
    expect(readHreflang("")).toEqual({ valid: false, problem: "empty" });
    expect(readHreflang("español")).toEqual({ valid: false, problem: "format" });
    expect(readHreflang("es-PE-x")).toEqual({ valid: false, problem: "format" });
  });

  it("warns when a valid language looks like a country code", () => {
    expect(readHreflang("ar")).toEqual({ valid: true, code: "ar", lookalike: { region: "AR", code: "es-AR" } });
    expect(readHreflang("uk")).toEqual({ valid: true, code: "uk", lookalike: { region: "GB", code: "en-GB" } });
    expect(readHreflang("ar-EG")).toEqual({ valid: true, code: "ar-EG" });
  });
});
