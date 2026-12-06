import { describe, expect, it } from "vitest";
import { countText } from "./logic";

describe("countText", () => {
  it("counts nothing in an empty text", () => {
    expect(countText("")).toEqual({
      characters: 0,
      charactersWithoutSpaces: 0,
      words: 0,
      sentences: 0,
      paragraphs: 0,
      lines: 0,
      readingSeconds: 0,
    });
  });

  it("counts words and characters", () => {
    const stats = countText("Hola mundo");
    expect(stats.words).toBe(2);
    expect(stats.characters).toBe(10);
    expect(stats.charactersWithoutSpaces).toBe(9);
  });

  it("splits sentences with opening question marks", () => {
    const stats = countText("¿Qué tal? Bien.");
    expect(stats.words).toBe(3);
    expect(stats.sentences).toBe(2);
  });

  it("keeps hyphenated words and numbers whole", () => {
    expect(countText("e-mail y 3.500 soles").words).toBe(4);
    expect(countText("l'été d’Ana, 12:30").words).toBe(3);
  });

  it("counts paragraphs and lines", () => {
    const stats = countText("a\n\nb\nc");
    expect(stats.paragraphs).toBe(2);
    expect(stats.lines).toBe(4);
  });

  it("counts an emoji with skin tone as one character", () => {
    expect(countText("👍🏽").characters).toBe(1);
  });

  it("estimates reading time at 200 words per minute", () => {
    expect(countText(Array(400).fill("palabra").join(" ")).readingSeconds).toBe(120);
  });
});
