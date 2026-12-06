import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [cleanText] = agentTools("es");
const signal = new AbortController().signal;

const pdf = [
  "El informe resume los resultados obtenidos durante el primer",
  "trimestre del año. Las ventas crecieron un 12 % respecto al mis-",
  "mo periodo del año anterior, impulsadas sobre todo por la demanda en",
  "Lima y Arequipa.",
].join("\n");

describe("clean_text", () => {
  it("is a read-only tool with every option of the page and its default", () => {
    expect(cleanText.name).toBe("clean_text");
    expect(cleanText.readOnly).toBe(true);
    expect(cleanText.input).toMatchObject({
      required: ["text"],
      properties: {
        spaces: { type: "boolean", default: true },
        emptyLines: { type: "boolean", default: true },
        brokenLines: { type: "boolean", default: true },
        lineBreaks: { type: "boolean", default: false },
        accents: { type: "boolean", default: false },
        emojis: { type: "boolean", default: false },
      },
    });
  });

  it("cleans with the page's defaults", () => {
    expect(cleanText.run({ text: `  ${pdf}\n\n\n\nFin.  ` }, signal)).toEqual({
      text:
        "El informe resume los resultados obtenidos durante el primer trimestre del año. Las ventas crecieron un 12 % respecto al mismo periodo del año anterior, impulsadas sobre todo por la demanda en Lima y Arequipa.\n\nFin.",
      changes: { spaces: 4, emptyLines: 2, brokenLines: 3, lineBreaks: 0, accents: 0, emojis: 0 },
    });
  });

  it("turns options on and off", () => {
    expect(
      cleanText.run({ text: "Canción 🎵\n\nAñejo  ", accents: true, emojis: true, lineBreaks: true, spaces: false }, signal),
    ).toEqual({
      text: "Cancion Añejo  ",
      changes: { spaces: 0, emptyLines: 0, brokenLines: 0, lineBreaks: 2, accents: 1, emojis: 1 },
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(cleanText.run({}, signal)).toEqual({ error: expect.stringContaining("text") });
    expect(cleanText.run({ text: "hola", accents: "yes" }, signal)).toEqual({
      error: "Set accents to true or false, or leave it out to use the default.",
    });
  });
});
