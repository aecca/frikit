import { describe, expect, it } from "vitest";
import { densityOf, keywordIn, prepare } from "./logic";

const sample = "Zapatillas para correr. Las zapatillas para correr son cómodas. Zapatillas baratas.";

describe("prepare", () => {
  it("splits the words into stretches that end at punctuation or line breaks", () => {
    expect(prepare("Hola, mundo. ¡Hola mundo!\nOtra línea", "es")).toEqual({
      segments: [["hola"], ["mundo"], ["hola", "mundo"], ["otra", "línea"]],
      words: 6,
    });
  });

  it("keeps numbers, hyphenated words and apostrophes whole", () => {
    expect(prepare("Cuesta 3.500 soles en e-commerce. It’s it's", "es").segments).toEqual([
      ["cuesta", "3.500", "soles", "en", "e-commerce"],
      ["it's", "it's"],
    ]);
  });
});

describe("densityOf", () => {
  it("counts every word and phrase against the total of words", () => {
    const density = densityOf(prepare(sample, "es"), null);
    expect(density.words).toBe(11);
    expect(density.unique).toBe(7);
    expect(density.single[0]).toEqual({ term: "zapatillas", count: 3, percent: (3 / 11) * 100 });
    expect(density.pairs.map((term) => [term.term, term.count])).toEqual([
      ["para correr", 2],
      ["zapatillas para", 2],
    ]);
    expect(density.triples.map((term) => term.term)).toEqual(["zapatillas para correr"]);
  });

  it("leaves out common words and phrases that start or end with one", () => {
    const density = densityOf(prepare(sample, "es"), "es");
    expect(density.words).toBe(11);
    expect(density.single.map((term) => [term.term, term.count])).toEqual([
      ["zapatillas", 3],
      ["correr", 2],
      ["baratas", 1],
      ["cómodas", 1],
    ]);
    expect(density.pairs).toEqual([]);
    expect(density.triples.map((term) => [term.term, term.count])).toEqual([["zapatillas para correr", 2]]);
  });

  it("shows phrases only when they repeat, and at most 20 of each", () => {
    const words = Array.from({ length: 30 }, (_, index) => `palabra${index}`).join(" ");
    const density = densityOf(prepare(words, "es"), null);
    expect(density.single).toHaveLength(20);
    expect(density.pairs).toEqual([]);
  });

  it("handles an empty text", () => {
    expect(densityOf(prepare("", "es"), "es")).toEqual({ words: 0, unique: 0, single: [], pairs: [], triples: [] });
  });
});

describe("keywordIn", () => {
  it("counts the whole phrase without crossing punctuation, ignoring case", () => {
    expect(keywordIn(prepare(sample, "es"), "Zapatillas para correr", "es")).toEqual({
      count: 2,
      percent: (2 / 11) * 100,
      status: "high",
    });
    expect(keywordIn(prepare("correr. zapatillas para", "es"), "para correr", "es")).toMatchObject({ count: 0 });
  });

  it("rates the density from missing to too high", () => {
    const text = (count: number, total: number) => [...Array(total - count).fill("texto"), ...Array(count).fill("clave")].join(" ");
    expect(keywordIn(prepare(text(0, 100), "es"), "clave", "es")?.status).toBe("missing");
    expect(keywordIn(prepare(text(1, 300), "es"), "clave", "es")?.status).toBe("low");
    expect(keywordIn(prepare(text(2, 100), "es"), "clave", "es")?.status).toBe("good");
    expect(keywordIn(prepare(text(4, 100), "es"), "clave", "es")?.status).toBe("high");
  });

  it("gives nothing when the keyword has no words", () => {
    expect(keywordIn(prepare(sample, "es"), " ¡! ", "es")).toBeNull();
  });
});
