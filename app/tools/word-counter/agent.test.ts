import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [countWords] = agentTools("es");
const signal = new AbortController().signal;

describe("count_words", () => {
  it("is a read-only tool that asks for the text", () => {
    expect(countWords.name).toBe("count_words");
    expect(countWords.readOnly).toBe(true);
    expect(countWords.input).toMatchObject({ required: ["text"] });
  });

  it("returns the same counts as the page", () => {
    expect(countWords.run({ text: "¿Qué tal? Bien.\n\nOtro párrafo 👍🏽" }, signal)).toEqual({
      characters: 31,
      charactersWithoutSpaces: 25,
      words: 5,
      sentences: 3,
      paragraphs: 2,
      lines: 3,
      readingSeconds: 2,
    });
  });

  it("counts an empty text as zero", () => {
    expect(countWords.run({ text: "" }, signal)).toMatchObject({ words: 0, characters: 0 });
  });

  it("explains what to send when the text is missing or not a string", () => {
    expect(countWords.run({}, signal)).toEqual({ error: expect.stringContaining("text") });
    expect(countWords.run({ text: 42 }, signal)).toEqual({ error: expect.stringContaining("text") });
  });
});
