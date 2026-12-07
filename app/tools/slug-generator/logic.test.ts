import { describe, expect, it } from "vitest";
import { isLength, slugify, slugLines } from "./logic";

const plain = { shortWords: null, maxLength: null };

describe("slugify", () => {
  it("lowercases, drops accents and joins words with hyphens", () => {
    expect(slugify("¿Qué es el SEO? Guía 2026", plain)).toBe("que-es-el-seo-guia-2026");
    expect(slugify("Ñandú & Cía.", plain)).toBe("nandu-cia");
    expect(slugify("São Paulo: ação e coração", plain)).toBe("sao-paulo-acao-e-coracao");
    expect(slugify("  Crème   brûlée  ", plain)).toBe("creme-brulee");
  });

  it("spells out letters that have no accent to remove", () => {
    expect(slugify("Straße Æble Łódź", plain)).toBe("strasse-aeble-lodz");
  });

  it("joins words split by apostrophes instead of breaking them", () => {
    expect(slugify("Don't stop: it’s O'Higgins", plain)).toBe("dont-stop-its-ohiggins");
  });

  it("leaves nothing when there are no letters or numbers", () => {
    expect(slugify("🎉 — ★", plain)).toBe("");
  });

  it("removes short words of the chosen language only", () => {
    expect(slugify("La casa de papel y el oro", { shortWords: "es", maxLength: null })).toBe("casa-papel-oro");
    expect(slugify("Dicas para o seu negócio no Brasil", { shortWords: "pt", maxLength: null })).toBe("dicas-seu-negocio-brasil");
    expect(slugify("The best of the year", { shortWords: "en", maxLength: null })).toBe("best-year");
    expect(slugify("No sé por qué no funciona", { shortWords: "es", maxLength: null })).toBe("no-se-que-no-funciona");
  });

  it("keeps the words when all of them are short", () => {
    expect(slugify("De la", { shortWords: "es", maxLength: null })).toBe("de-la");
  });

  it("cuts at the last whole word that fits", () => {
    expect(slugify("Guía completa de zapatillas para correr", { shortWords: null, maxLength: 20 })).toBe("guia-completa-de");
    expect(slugify("Guía completa", { shortWords: null, maxLength: 13 })).toBe("guia-completa");
    expect(slugify("Guía completa", { shortWords: null, maxLength: 5 })).toBe("guia");
    expect(slugify("Supercalifragilístico", { shortWords: null, maxLength: 8 })).toBe("supercal");
  });
});

describe("slugLines", () => {
  it("makes one slug per line, keeping empty lines in place and dropping the trailing ones", () => {
    expect(slugLines("Hola mundo\n\nAdiós\r\n\n", plain)).toEqual([
      { title: "Hola mundo", slug: "hola-mundo" },
      { title: "", slug: "" },
      { title: "Adiós", slug: "adios" },
    ]);
    expect(slugLines("", plain)).toEqual([]);
  });
});

describe("isLength", () => {
  it("takes whole numbers from 1 to 500", () => {
    expect(isLength(60)).toBe(true);
    expect(isLength(0)).toBe(false);
    expect(isLength(501)).toBe(false);
    expect(isLength(12.5)).toBe(false);
    expect(isLength(null)).toBe(false);
  });
});
