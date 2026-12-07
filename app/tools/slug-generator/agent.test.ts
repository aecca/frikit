import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [makeSlugs] = agentTools("es");
const signal = new AbortController().signal;

describe("make_slugs", () => {
  it("is a read-only tool that asks for the titles", () => {
    expect(makeSlugs.name).toBe("make_slugs");
    expect(makeSlugs.readOnly).toBe(true);
    expect(makeSlugs.input).toMatchObject({ required: ["titles"] });
  });

  it("makes the same slugs as the page", () => {
    expect(makeSlugs.run({ titles: ["¿Qué es el SEO?", "Guía de zapatillas para correr"] }, signal)).toEqual({
      slugs: ["que-es-el-seo", "guia-de-zapatillas-para-correr"],
    });
    expect(makeSlugs.run({ titles: ["Guía de zapatillas para correr"], remove_short_words: true, max_length: 20 }, signal)).toEqual({
      slugs: ["guia-zapatillas"],
    });
    expect(makeSlugs.run({ titles: ["Pan & queso"], language: "en" }, signal)).toEqual({ slugs: ["pan-and-queso"] });
  });

  it("points at repeated slugs and numbers them when asked", () => {
    const titles = ["Zapatillas", "Zapatillas!", "Medias"];
    expect(makeSlugs.run({ titles }, signal)).toEqual({ slugs: ["zapatillas", "zapatillas", "medias"], repeated: ["zapatillas"] });
    expect(makeSlugs.run({ titles, number_repeats: true }, signal)).toEqual({ slugs: ["zapatillas", "zapatillas-2", "medias"] });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(makeSlugs.run({ titles: "hola" }, signal)).toEqual({ error: "Send titles as a list of strings." });
    expect(makeSlugs.run({ titles: ["a"], language: "fr" }, signal)).toEqual({ error: "Set language to es, pt or en." });
    expect(makeSlugs.run({ titles: ["a"], remove_short_words: "es" }, signal)).toEqual({ error: "Set remove_short_words to true or false." });
    expect(makeSlugs.run({ titles: ["a"], max_length: 0 }, signal)).toEqual({
      error: "Set max_length to a whole number from 1 to 500, or leave it out.",
    });
  });
});
