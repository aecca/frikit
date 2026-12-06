import { describe, expect, it } from "vitest";
import { type Comparison, compareTexts, defaultLimits, type DiffMode, diffTokens, lineTokens, wordTokens } from "./logic";

function side(result: Comparison, which: "before" | "after") {
  const skipped = which === "before" ? "added" : "removed";
  return result.parts
    .filter((part) => part.type !== skipped)
    .map((part) => part.text)
    .join("");
}

function expectRebuilds(before: string, after: string, mode: DiffMode) {
  const result = compareTexts(before, after, mode);
  const rebuild = (text: string) => {
    const trimmed = text.replace(/\n+$/, "");
    return result.mode === "lines" ? lineTokens(trimmed).join("") : trimmed;
  };
  expect(side(result, "before")).toBe(rebuild(before));
  expect(side(result, "after")).toBe(rebuild(after));
  return result;
}

function seeded(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % max;
  };
}

function longestCommon(a: string[], b: string[]) {
  const table = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      table[i][j] = a[i - 1] === b[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1]);
    }
  }
  return table[a.length][b.length];
}

describe("compareTexts by words", () => {
  it("finds no changes in identical texts", () => {
    expect(compareTexts("Hola mundo", "Hola mundo", "words")).toEqual({
      mode: "words",
      fallback: false,
      parts: [{ type: "equal", text: "Hola mundo" }],
      changes: 0,
      added: 0,
      removed: 0,
    });
  });

  it("handles empty sides", () => {
    expect(compareTexts("", "", "words").parts).toEqual([]);
    expect(compareTexts("", "Hola mundo", "words")).toMatchObject({
      parts: [{ type: "added", text: "Hola mundo" }],
      changes: 1,
      added: 2,
      removed: 0,
    });
    expect(compareTexts("Hola mundo", "", "words")).toMatchObject({
      parts: [{ type: "removed", text: "Hola mundo" }],
      changes: 1,
      added: 0,
      removed: 2,
    });
  });

  it("inserts at the start, middle and end", () => {
    expect(compareTexts("dos tres", "uno dos tres", "words").parts).toEqual([
      { type: "added", text: "uno " },
      { type: "equal", text: "dos tres" },
    ]);
    expect(compareTexts("uno tres", "uno dos tres", "words").parts).toEqual([
      { type: "equal", text: "uno " },
      { type: "added", text: "dos " },
      { type: "equal", text: "tres" },
    ]);
    expect(compareTexts("uno dos", "uno dos tres", "words").parts).toEqual([
      { type: "equal", text: "uno dos" },
      { type: "added", text: " tres" },
    ]);
  });

  it("deletes at the start, middle and end", () => {
    expect(compareTexts("uno dos tres", "dos tres", "words").parts).toEqual([
      { type: "removed", text: "uno " },
      { type: "equal", text: "dos tres" },
    ]);
    expect(compareTexts("uno dos tres", "uno tres", "words").parts).toEqual([
      { type: "equal", text: "uno " },
      { type: "removed", text: "dos " },
      { type: "equal", text: "tres" },
    ]);
    expect(compareTexts("uno dos tres", "uno dos", "words").parts).toEqual([
      { type: "equal", text: "uno dos" },
      { type: "removed", text: " tres" },
    ]);
  });

  it("replaces at the start, middle and end, removed before added", () => {
    expect(compareTexts("Hola mundo", "Chau mundo", "words").parts).toEqual([
      { type: "removed", text: "Hola" },
      { type: "added", text: "Chau" },
      { type: "equal", text: " mundo" },
    ]);
    expect(compareTexts("El gato negro duerme", "El perro negro duerme", "words")).toMatchObject({
      parts: [
        { type: "equal", text: "El " },
        { type: "removed", text: "gato" },
        { type: "added", text: "perro" },
        { type: "equal", text: " negro duerme" },
      ],
      changes: 1,
      added: 1,
      removed: 1,
    });
    expect(compareTexts("Hola mundo", "Hola amigos", "words").parts).toEqual([
      { type: "equal", text: "Hola " },
      { type: "removed", text: "mundo" },
      { type: "added", text: "amigos" },
    ]);
  });

  it("groups nearby changes instead of breaking them up around spaces", () => {
    expect(compareTexts("el gato negro duerme", "la gata blanca duerme", "words")).toMatchObject({
      parts: [
        { type: "removed", text: "el gato negro" },
        { type: "added", text: "la gata blanca" },
        { type: "equal", text: " duerme" },
      ],
      changes: 1,
      added: 3,
      removed: 3,
    });
  });

  it("counts changes in punctuation without counting them as words", () => {
    expect(compareTexts("Hola, mundo.", "Hola mundo!", "words")).toMatchObject({
      parts: [
        { type: "equal", text: "Hola" },
        { type: "removed", text: "," },
        { type: "equal", text: " mundo" },
        { type: "removed", text: "." },
        { type: "added", text: "!" },
      ],
      changes: 2,
      added: 0,
      removed: 0,
    });
  });

  it("tells accents apart, but not the way they were typed", () => {
    expect(compareTexts("la canción", "la cancion", "words").changes).toBe(1);
    expect(compareTexts("la canción", "la canción", "words").changes).toBe(0);
  });

  it("ignores Windows line breaks and a final line break", () => {
    expect(compareTexts("uno\r\ndos\r\n", "uno\ndos", "words").changes).toBe(0);
  });

  it("keeps every token so both texts can be rebuilt", () => {
    expect(wordTokens("e-mail, 3.500 soles; ¿qué tal?\n👍🏽").join("")).toBe("e-mail, 3.500 soles; ¿qué tal?\n👍🏽");
    const random = seeded(3);
    const vocabulary = ["el", "la", "casa", "perro", "año", "niño", "3.500", ",", ".", "¿", "?", "\n"];
    for (let round = 0; round < 40; round++) {
      const words = Array.from({ length: 60 }, () => vocabulary[random(vocabulary.length)]);
      const edited = words.filter(() => random(5) > 0).map((word) => (random(8) === 0 ? "nuevo" : word));
      expectRebuilds(words.join(" "), edited.join(" "), "words");
    }
  });
});

describe("diffTokens", () => {
  it("finds the smallest set of changes", () => {
    const random = seeded(5);
    for (let round = 0; round < 500; round++) {
      const letters = 2 + random(5);
      const a = Array.from({ length: random(40) }, () => String(random(letters)));
      const b = random(2)
        ? Array.from({ length: random(40) }, () => String(random(letters)))
        : a.filter(() => random(4) > 0).map((token) => (random(6) ? token : String(random(letters))));
      const { parts, complete } = diffTokens(a, b, Number.POSITIVE_INFINITY);
      const kept = parts.filter((part) => part.type === "equal").reduce((sum, part) => sum + part.text.length, 0);
      expect(complete).toBe(true);
      expect(kept).toBe(longestCommon(a, b));
      expect(parts.filter((part) => part.type !== "added").map((part) => part.text).join("")).toBe(a.join(""));
      expect(parts.filter((part) => part.type !== "removed").map((part) => part.text).join("")).toBe(b.join(""));
    }
  });
});

describe("compareTexts by lines", () => {
  it("compares whole lines", () => {
    expect(compareTexts("uno\ndos\ntres", "uno\nDOS\ntres\ncuatro", "lines")).toEqual({
      mode: "lines",
      fallback: false,
      parts: [
        { type: "equal", text: "uno\n" },
        { type: "removed", text: "dos\n" },
        { type: "added", text: "DOS\n" },
        { type: "equal", text: "tres\n" },
        { type: "added", text: "cuatro\n" },
      ],
      changes: 2,
      added: 2,
      removed: 1,
    });
  });

  it("does not mark the last line as changed when a line is added after it", () => {
    expect(compareTexts("a\nb", "a\nb\nc", "lines").parts).toEqual([
      { type: "equal", text: "a\nb\n" },
      { type: "added", text: "c\n" },
    ]);
  });

  it("counts empty lines", () => {
    expect(compareTexts("a\nb", "a\n\n\nb", "lines")).toMatchObject({ changes: 1, added: 2, removed: 0 });
    expect(compareTexts("", "a\nb", "lines")).toMatchObject({ changes: 1, added: 2, removed: 0 });
  });
});

describe("very large texts", () => {
  it("compares by lines when there are too many words", () => {
    const before = "palabra ".repeat(defaultLimits.maxWordTokens / 2 + 1);
    const result = compareTexts(before, `${before}final`, "words");
    expect(result).toMatchObject({ mode: "lines", fallback: true, changes: 1, added: 1, removed: 1 });
  });

  it("compares by lines when the word comparison takes too long", () => {
    const random = seeded(11);
    const line = () => Array.from({ length: 12 }, () => `w${random(500)}`).join(" ");
    const lines = Array.from({ length: 80 }, line);
    const edited = lines.map((text, index) => (index % 3 === 0 ? line() : text));
    const limits = { maxWordTokens: 100_000, wordBudget: 1_000, lineBudget: 1_000_000 };
    const result = compareTexts(lines.join("\n"), edited.join("\n"), "words", limits);
    expect(result).toMatchObject({ mode: "lines", fallback: true, changes: 27, added: 27, removed: 27 });
    expect(compareTexts(lines.join("\n"), edited.join("\n"), "words")).toMatchObject({ mode: "words", fallback: false });
  });

  it("still gives a correct result when even lines take too long", () => {
    const before = Array.from({ length: 300 }, (_, index) => `línea ${index}`).join("\n");
    const after = Array.from({ length: 300 }, (_, index) => `línea ${index % 2 ? index : -index}`).join("\n");
    const result = compareTexts(before, after, "lines", { maxWordTokens: 0, wordBudget: 0, lineBudget: 10 });
    expect(side(result, "before")).toBe(lineTokens(before).join(""));
    expect(side(result, "after")).toBe(lineTokens(after).join(""));
  });
});
