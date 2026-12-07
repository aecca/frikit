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
    expect(
      makeSlugs.run({ titles: ["Guía de zapatillas para correr"], remove_short_words: "es", max_length: 20 }, signal),
    ).toEqual({ slugs: ["guia-zapatillas"] });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(makeSlugs.run({ titles: "hola" }, signal)).toEqual({ error: "Send titles as a list of strings." });
    expect(makeSlugs.run({ titles: ["a"], remove_short_words: "fr" }, signal)).toEqual({
      error: "Set remove_short_words to es, pt or en, or leave it out.",
    });
    expect(makeSlugs.run({ titles: ["a"], max_length: 0 }, signal)).toEqual({
      error: "Set max_length to a whole number from 1 to 500, or leave it out.",
    });
  });
});
