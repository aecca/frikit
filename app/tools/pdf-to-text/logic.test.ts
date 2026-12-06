import { describe, expect, it } from "vitest";
import { countWords, hasText, joinPages, numberPages, textName } from "./logic";

describe("numberPages", () => {
  it("numbers the pages from one in reading order", () => {
    expect(numberPages(["Uno", "", "Tres"])).toEqual([
      { number: 1, text: "Uno" },
      { number: 2, text: "" },
      { number: 3, text: "Tres" },
    ]);
    expect(numberPages([])).toEqual([]);
  });
});

describe("joinPages", () => {
  it("returns a single page as it is", () => {
    expect(joinPages(numberPages(["Hola\n\nmundo"]), "Página")).toBe("Hola\n\nmundo");
  });

  it("marks where each page starts with the given word", () => {
    expect(joinPages(numberPages(["Uno", "", "Tres"]), "Página")).toBe("— Página 1 —\n\nUno\n\n— Página 2 —\n\n— Página 3 —\n\nTres");
    expect(joinPages(numberPages(["One", "Two"]), "Page")).toBe("— Page 1 —\n\nOne\n\n— Page 2 —\n\nTwo");
  });
});

describe("hasText", () => {
  it("is false only when every page is blank", () => {
    expect(hasText(numberPages(["", "  \n"]))).toBe(false);
    expect(hasText(numberPages(["", "a"]))).toBe(true);
    expect(hasText([])).toBe(false);
  });
});

describe("countWords", () => {
  it("counts the words of every page and never the page markers", () => {
    expect(countWords(numberPages(["Hola  mundo\n\notra línea", "", "  fin. "]))).toBe(5);
    expect(countWords(numberPages(["", " \n "]))).toBe(0);
    expect(countWords([])).toBe(0);
  });
});

describe("textName", () => {
  it("keeps the name with a .txt extension", () => {
    expect(textName("Contrato firmado.pdf")).toBe("Contrato firmado.txt");
  });
});
