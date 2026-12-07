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
      html: false,
      topWords: [{ term: "zapatillas", count: 3, percent: 27.27 }, { term: "correr" }, { term: "baratas" }, { term: "cómodas" }],
      topPairs: [],
      topTriples: [{ term: "zapatillas para correr", count: 2, percent: 18.18 }],
    });
    expect(checkDensity.run({ text, ignore_common_words: false }, signal)).toMatchObject({
      topPairs: [{ term: "para correr" }, { term: "zapatillas para" }],
    });
  });

  it("reads HTML as the text people see and groups plurals", () => {
    const result = checkDensity.run({ text: "<p>Running shoe.</p><script>shoes()</script><p>Running shoes, running shoes.</p>", language: "en" }, signal);
    expect(result).toMatchObject({
      html: true,
      words: 6,
      topWords: [{ term: "running", count: 3 }, { term: "shoes", forms: ["shoes", "shoe"], count: 3 }],
      topPairs: [{ term: "running shoes", forms: ["running shoes", "running shoe"], count: 3 }],
    });
  });

  it("counts the keyword when there is one", () => {
    expect(checkDensity.run({ text, keyword: "zapatilla" }, signal)).toMatchObject({
      keyword: { count: 3, percent: 27.27, status: "repeated" },
    });
    expect(checkDensity.run({ text, keyword: "ofertas" }, signal)).toMatchObject({ keyword: { count: 0, status: "missing" } });
    expect(checkDensity.run({ text }, signal)).not.toHaveProperty("keyword");
  });

  it("explains what to fix when the input is wrong", () => {
    expect(checkDensity.run({}, signal)).toEqual({ error: "Send the text to analyze as a string in text." });
    expect(checkDensity.run({ text, language: "fr" }, signal)).toEqual({ error: "Set language to es, pt or en." });
    expect(checkDensity.run({ text, ignore_common_words: "es" }, signal)).toEqual({ error: "Set ignore_common_words to true or false." });
    expect(checkDensity.run({ text, keyword: 3 }, signal)).toEqual({ error: "Send keyword as a string, or leave it out." });
  });
});
