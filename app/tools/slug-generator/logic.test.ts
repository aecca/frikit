import { describe, expect, it } from "vitest";
import type { Lang } from "~/lib/paths";
import { isLength, numberRepeats, repeatedSlugs, slugify, slugLines } from "./logic";

const plain = { lang: "es" as Lang, removeShort: false, maxLength: null };

describe("slugify", () => {
  it("lowercases, drops accents and joins words with hyphens", () => {
    expect(slugify("¿Qué es el SEO? Guía 2026", plain)).toBe("que-es-el-seo-guia-2026");
    expect(slugify("São Paulo: ação e coração", plain)).toBe("sao-paulo-acao-e-coracao");
    expect(slugify("  Crème   brûlée  ", plain)).toBe("creme-brulee");
  });

  it("spells out letters that have no accent to remove", () => {
    expect(slugify("Straße Æble Łódź", plain)).toBe("strasse-aeble-lodz");
  });

  it("writes Cyrillic and Greek in Latin letters", () => {
    expect(slugify("Москва", plain)).toBe("moskva");
    expect(slugify("Щедрый подарок, ёлка и объявление", plain)).toBe("shchedryy-podarok-yolka-i-obyavlenie");
    expect(slugify("Київ", plain)).toBe("kiyiv");
    expect(slugify("Αθήνα και Θεσσαλονίκη", plain)).toBe("athina-kai-thessaloniki");
    expect(slugify("ΜΟΥΣΕΊΟ Ευρώπης", plain)).toBe("mouseio-evropis");
  });

  it("joins dotted abbreviations instead of splitting their letters", () => {
    expect(slugify("Inversiones Andinas S.A.C.", plain)).toBe("inversiones-andinas-sac");
    expect(slugify("Comercial E.I.R.L. Lima", plain)).toBe("comercial-eirl-lima");
    expect(slugify("Grupo S. A. C. y U.S.A", plain)).toBe("grupo-sac-y-usa");
    expect(slugify("Vitamina C. A diario", plain)).toBe("vitamina-c-a-diario");
    expect(slugify("Sr. Pérez y la Sra. Ruiz", plain)).toBe("sr-perez-y-la-sra-ruiz");
  });

  it("writes & as the language's and between words, and joins it inside names", () => {
    expect(slugify("Ñandú & Cía.", plain)).toBe("nandu-y-cia");
    expect(slugify("Ñandú & Cía.", { ...plain, lang: "pt" })).toBe("nandu-e-cia");
    expect(slugify("Ñandú & Cía.", { ...plain, lang: "en" })).toBe("nandu-and-cia");
    expect(slugify("Ropa H&M y AT&T", plain)).toBe("ropa-hm-y-att");
    expect(slugify("Pan & queso", { ...plain, removeShort: true })).toBe("pan-queso");
  });

  it("joins words split by apostrophes instead of breaking them", () => {
    expect(slugify("Don't stop: it’s O'Higgins", plain)).toBe("dont-stop-its-ohiggins");
  });

  it("leaves nothing when there are no letters or numbers", () => {
    expect(slugify("🎉 — ★", plain)).toBe("");
  });

  it("removes short words of the chosen language only", () => {
    expect(slugify("La casa de papel y el oro", { ...plain, removeShort: true })).toBe("casa-papel-oro");
    expect(slugify("Dicas para o seu negócio no Brasil", { ...plain, lang: "pt", removeShort: true })).toBe("dicas-seu-negocio-brasil");
    expect(slugify("The best of the year", { ...plain, lang: "en", removeShort: true })).toBe("best-year");
    expect(slugify("No sé por qué no funciona", { ...plain, removeShort: true })).toBe("no-se-que-no-funciona");
  });

  it("keeps the words when all of them are short", () => {
    expect(slugify("De la", { ...plain, removeShort: true })).toBe("de-la");
  });

  it("cuts at the last whole word that fits", () => {
    expect(slugify("Guía completa de zapatillas para correr", { ...plain, maxLength: 20 })).toBe("guia-completa-de");
    expect(slugify("Guía completa", { ...plain, maxLength: 13 })).toBe("guia-completa");
    expect(slugify("Guía completa", { ...plain, maxLength: 5 })).toBe("guia");
    expect(slugify("Supercalifragilístico", { ...plain, maxLength: 8 })).toBe("supercal");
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

describe("repeats", () => {
  it("finds slugs that more than one title gives", () => {
    expect([...repeatedSlugs(["zapatillas", "", "medias", "zapatillas", "", "medias", "zapatillas"])]).toEqual(["zapatillas", "medias"]);
    expect(repeatedSlugs(["a", "b", ""]).size).toBe(0);
  });

  it("numbers the later copies without taking a slug already in the list", () => {
    expect(numberRepeats(["zapatillas", "zapatillas-2", "zapatillas", "", "", "zapatillas"], null)).toEqual([
      "zapatillas",
      "zapatillas-2",
      "zapatillas-3",
      "",
      "",
      "zapatillas-4",
    ]);
  });

  it("keeps numbered slugs within the maximum length", () => {
    expect(numberRepeats(["guia-de-zapatillas", "guia-de-zapatillas"], 18)).toEqual(["guia-de-zapatillas", "guia-de-2"]);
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
