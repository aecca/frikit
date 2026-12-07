import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [checkDensity] = agentTools("es");
const signal = new AbortController().signal;
const text = "Zapatillas para correr. Las zapatillas para correr son cómodas. Zapatillas baratas.";

describe("check_keyword_density", () => {
  it("is a read-only tool that asks for the text", () => {
    expect(checkDensity.name).toBe("check_keyword_density");
    expect(checkDensity.readOnly).toBe(true);
    expect(checkDensity.input).toMatchObject({ required: ["text"] });
  });

  it("leaves out the page language's common words unless asked not to", () => {
    expect(checkDensity.run({ text }, signal)).toMatchObject({
      words: 11,
      unique: 7,
      topWords: [{ term: "zapatillas", count: 3, percent: 27.27 }, { term: "correr" }, { term: "baratas" }, { term: "cómodas" }],
      topPairs: [],
      topTriples: [{ term: "zapatillas para correr", count: 2, percent: 18.18 }],
    });
    expect(checkDensity.run({ text, ignore_common_words: "none" }, signal)).toMatchObject({
      topPairs: [{ term: "para correr" }, { term: "zapatillas para" }],
    });
  });

  it("counts the keyword when there is one", () => {
    expect(checkDensity.run({ text, keyword: "zapatillas" }, signal)).toMatchObject({
      keyword: { count: 3, percent: 27.27, status: "high" },
    });
    expect(checkDensity.run({ text }, signal)).not.toHaveProperty("keyword");
  });

  it("explains what to fix when the input is wrong", () => {
    expect(checkDensity.run({}, signal)).toEqual({ error: "Send the text to analyze as a string in text." });
    expect(checkDensity.run({ text, ignore_common_words: "fr" }, signal)).toEqual({
      error: "Set ignore_common_words to es, pt, en or none.",
    });
    expect(checkDensity.run({ text, keyword: 3 }, signal)).toEqual({ error: "Send keyword as a string, or leave it out." });
  });
});
