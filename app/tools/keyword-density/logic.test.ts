import { describe, expect, it } from "vitest";
import { densityOf, keywordIn, looksLikeHtml, prepare, visibleText } from "./logic";

const sample = "Zapatillas para correr. Las zapatillas para correr son cómodas. Zapatillas baratas.";

function counts(terms: { term: string; count: number }[]) {
  return terms.map((term) => [term.term, term.count]);
}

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
    const density = densityOf(prepare(sample, "es"), "es", false);
    expect(density.words).toBe(11);
    expect(density.unique).toBe(7);
    expect(density.single[0]).toEqual({ term: "zapatillas", forms: ["zapatillas"], count: 3, percent: (3 / 11) * 100 });
    expect(counts(density.pairs)).toEqual([
      ["para correr", 2],
      ["zapatillas para", 2],
    ]);
    expect(density.triples.map((term) => term.term)).toEqual(["zapatillas para correr"]);
  });

  it("leaves out common words and phrases that start or end with one", () => {
    const density = densityOf(prepare(sample, "es"), "es", true);
    expect(density.words).toBe(11);
    expect(counts(density.single)).toEqual([
      ["zapatillas", 3],
      ["correr", 2],
      ["baratas", 1],
      ["cómodas", 1],
    ]);
    expect(density.pairs).toEqual([]);
    expect(counts(density.triples)).toEqual([["zapatillas para correr", 2]]);
  });

  it("knows the common words of each language", () => {
    const words = (text: string, lang: "es" | "pt" | "en") => densityOf(prepare(text, lang), lang, true).single.map((term) => term.term);
    expect(words("Nosotros estábamos aquí porque ustedes tenían zapatillas", "es")).toEqual(["zapatillas"]);
    expect(words("Nós já tínhamos daquele tênis naquela loja", "pt")).toEqual(["loja", "tênis"]);
    expect(words("We've always had those shoes, haven't we", "en")).toEqual(["shoes"]);
  });

  it("counts singular and plural together and names the group by its most used form", () => {
    const density = densityOf(prepare("Zapatilla roja. Zapatillas rojas, zapatillas. Canción y canciones. Luz, luces y más luces. El mes y los meses.", "es"), "es", true);
    expect(density.single.map((term) => [term.term, term.forms, term.count])).toEqual([
      ["luces", ["luces", "luz"], 3],
      ["zapatillas", ["zapatillas", "zapatilla"], 3],
      ["canción", ["canción", "canciones"], 2],
      ["mes", ["mes", "meses"], 2],
      ["roja", ["roja", "rojas"], 2],
    ]);
  });

  it("groups plurals in Portuguese and English too, without joining different words", () => {
    const portuguese = densityOf(prepare("Canção, canções. Animal, animais. Homem, homens. Papel, papéis. Pão, pães.", "pt"), "pt", true);
    expect(portuguese.single.map((term) => term.forms)).toEqual([
      ["animais", "animal"],
      ["canção", "canções"],
      ["homem", "homens"],
      ["pães", "pão"],
      ["papéis", "papel"],
    ]);
    const english = densityOf(prepare("City, cities. Box, boxes. Shoe, shoes. Leaf, leaves. New, news.", "en"), "en", true);
    expect(english.single.map((term) => term.forms)).toEqual([
      ["box", "boxes"],
      ["cities", "city"],
      ["leaf", "leaves"],
      ["shoe", "shoes"],
      ["new"],
      ["news"],
    ]);
  });

  it("counts phrases with the same grouping", () => {
    const density = densityOf(prepare("Zapatilla para correr. Zapatillas para correr. Zapatillas para correr.", "es"), "es", true);
    expect(density.triples).toEqual([
      { term: "zapatillas para correr", forms: ["zapatillas para correr", "zapatilla para correr"], count: 3, percent: (3 / 9) * 100 },
    ]);
  });

  it("shows phrases only when they repeat, and at most 20 of each", () => {
    const words = Array.from({ length: 30 }, (_, index) => `palabra${index}`).join(" ");
    const density = densityOf(prepare(words, "es"), "es", false);
    expect(density.single).toHaveLength(20);
    expect(density.pairs).toEqual([]);
  });

  it("handles an empty text", () => {
    expect(densityOf(prepare("", "es"), "es", true)).toEqual({ words: 0, unique: 0, single: [], pairs: [], triples: [] });
  });
});

describe("keywordIn", () => {
  it("counts the whole phrase without crossing punctuation, ignoring case", () => {
    expect(keywordIn(prepare(sample, "es"), "Zapatillas para correr", "es", "es")).toEqual({
      count: 2,
      percent: (2 / 11) * 100,
      status: "present",
    });
    expect(keywordIn(prepare("correr. zapatillas para", "es"), "para correr", "es", "es")).toMatchObject({ count: 0, status: "missing" });
  });

  it("finds the keyword in singular or plural", () => {
    expect(keywordIn(prepare(sample, "es"), "zapatilla para correr", "es", "es")).toMatchObject({ count: 2 });
    expect(keywordIn(prepare("Una canción. Otra canción.", "es"), "canciones", "es", "es")).toMatchObject({ count: 2 });
  });

  it("says when the keyword is missing or repeated so much it can read as forced", () => {
    const text = (count: number, total: number) => [...Array(total - count).fill("texto"), ...Array(count).fill("clave")].join(" ");
    expect(keywordIn(prepare(text(0, 100), "es"), "clave", "es", "es")?.status).toBe("missing");
    expect(keywordIn(prepare(text(1, 300), "es"), "clave", "es", "es")?.status).toBe("present");
    expect(keywordIn(prepare(text(5, 100), "es"), "clave", "es", "es")?.status).toBe("present");
    expect(keywordIn(prepare(text(6, 100), "es"), "clave", "es", "es")?.status).toBe("repeated");
    expect(keywordIn(prepare(text(2, 10), "es"), "clave", "es", "es")?.status).toBe("present");
  });

  it("gives nothing when the keyword has no words", () => {
    expect(keywordIn(prepare(sample, "es"), " ¡! ", "es", "es")).toBeNull();
  });
});

describe("visibleText", () => {
  const page = `<!DOCTYPE html><html lang="es"><head><title>Título oculto</title>
<meta name="description" content="Descripción oculta">
<style>.zapatillas { color: red }</style>
<script>var zapatillas = "<p>no</p>"; if (a < b) {}</script></head>
<body><nav><a href="/">Inicio</a></nav>
<h1>Zapatillas para correr</h1>
<p>Las mejores <strong>zapatillas</strong>
   para&nbsp;correr en Lima.<br>Env&iacute;o gratis.</p>
<div hidden><p>Oculto <div>doble</div></p></div><p>Visible</p>
<p style="display: none">Tampoco</p><!-- comentario <p>no</p> -->
<template><p>Plantilla</p></template><noscript>Activa JavaScript</noscript>
<svg viewBox="0 0 10 10"><title>Icono</title><text>svg</text></svg>
<p>Precio: S/&#160;199 &amp; env&#xED;o</p></body></html>`;

  it("tells HTML from plain text", () => {
    expect(looksLikeHtml(page)).toBe(true);
    expect(looksLikeHtml("<p>Hola</p>")).toBe(true);
    expect(looksLikeHtml("Precio < 100 y > 50")).toBe(false);
    expect(looksLikeHtml("Zapatillas para correr")).toBe(false);
  });

  it("keeps only the text people see, with blocks as separate lines", () => {
    expect(prepare(visibleText(page), "es").segments).toEqual([
      ["inicio"],
      ["zapatillas", "para", "correr"],
      ["las", "mejores", "zapatillas", "para", "correr", "en", "lima"],
      ["envío", "gratis"],
      ["visible"],
      ["precio"],
      ["s"],
      ["199", "envío"],
    ]);
  });

  it("ends a head without a closing tag at the body", () => {
    expect(visibleText("<head><title>No</title><meta charset=utf-8><body><p>Sí</p>").trim()).toBe("Sí");
  });
});
