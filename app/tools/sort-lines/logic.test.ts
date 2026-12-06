import { describe, expect, it } from "vitest";
import { seededRandomInt as seeded } from "~/lib/random";
import { type SortOptions, sortLines } from "./logic";

const defaults: SortOptions = { order: "az", removeDuplicates: true, removeEmpty: true, ignoreCase: true };

const words = ["Item 10", "item 2", "Árbol", "arbol", "Zapato", "zorro", "ñandú", "nube", "Óscar", "oso", "Ola", "10", "2", "1"];

describe("sortLines", () => {
  it("sorts like people expect: numbers by value, accents next to their letter, ñ after n", () => {
    expect(sortLines(words.join("\n"), { ...defaults, removeDuplicates: false }, "es").text.split("\n")).toEqual([
      "1",
      "2",
      "10",
      "Árbol",
      "arbol",
      "item 2",
      "Item 10",
      "nube",
      "ñandú",
      "Ola",
      "Óscar",
      "oso",
      "Zapato",
      "zorro",
    ]);
  });

  it("puts lowercase and unaccented words first when case and accents count", () => {
    const options = { ...defaults, removeDuplicates: false, ignoreCase: false };
    expect(sortLines("Árbol\narbol\nÁrbol\nbanana", options, "es").text).toBe("arbol\nÁrbol\nÁrbol\nbanana");
  });

  it("sorts from Z to A", () => {
    expect(sortLines("b\nc\na\nItem 2\nItem 10", { ...defaults, order: "za" }, "es").text).toBe(
      "Item 10\nItem 2\nc\nb\na",
    );
  });

  it("removes duplicates ignoring case, accents and spaces, keeping the first copy", () => {
    const result = sortLines("pera\nManzana\nPERA  \nmanzána\n  manzana", { ...defaults, order: "none" }, "es");
    expect(result).toEqual({ text: "pera\nManzana", lines: 2, duplicates: 3, empty: 0 });
  });

  it("only removes exact duplicates when case and accents count", () => {
    const options = { ...defaults, order: "none" as const, ignoreCase: false };
    expect(sortLines("pera\nPera\npéra\npera \npera", options, "es")).toEqual({
      text: "pera\nPera\npéra",
      lines: 3,
      duplicates: 2,
      empty: 0,
    });
  });

  it("keeps duplicates when asked to", () => {
    expect(sortLines("b\na\nb", { ...defaults, removeDuplicates: false }, "es").text).toBe("a\nb\nb");
  });

  it("removes empty lines or keeps them on top", () => {
    expect(sortLines("b\n\n   \na\n", defaults, "es")).toEqual({ text: "a\nb\n", lines: 2, duplicates: 0, empty: 2 });
    expect(sortLines("b\n\n   \na", { ...defaults, removeEmpty: false }, "es").text).toBe("\n\na\nb");
  });

  it("only cleans when the order stays as it is", () => {
    expect(sortLines(" zeta \nalfa\n\nzeta\nbeta", { ...defaults, order: "none" }, "es").text).toBe("zeta\nalfa\nbeta");
  });

  it("keeps Windows line breaks", () => {
    expect(sortLines("b\r\na\r\n", defaults, "es").text).toBe("a\r\nb\r\n");
  });

  it("handles an empty text", () => {
    expect(sortLines("", defaults, "es")).toEqual({ text: "", lines: 0, duplicates: 0, empty: 0 });
  });

  it("shuffles with the given random source and keeps every item", () => {
    const text = Array.from({ length: 50 }, (_, index) => `Item ${index}`).join("\n");
    const result = sortLines(text, { ...defaults, order: "random" }, "es", seeded(7));
    expect(result.text).not.toBe(text);
    expect(result.text.split("\n").sort()).toEqual(text.split("\n").sort());
    expect(sortLines(text, { ...defaults, order: "random" }, "es", seeded(7)).text).toBe(result.text);
  });
});
