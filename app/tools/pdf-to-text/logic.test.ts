import { describe, expect, it } from "vitest";
import { hasText, joinPages, textName } from "./logic";

describe("joinPages", () => {
  it("returns a single page as it is", () => {
    expect(joinPages(["Hola\n\nmundo"], "es")).toBe("Hola\n\nmundo");
  });

  it("marks where each page starts, in each language", () => {
    expect(joinPages(["Uno", "", "Tres"], "es")).toBe("— Página 1 —\n\nUno\n\n— Página 2 —\n\n— Página 3 —\n\nTres");
    expect(joinPages(["Um", "Dois"], "pt")).toBe("— Página 1 —\n\nUm\n\n— Página 2 —\n\nDois");
    expect(joinPages(["One", "Two"], "en")).toBe("— Page 1 —\n\nOne\n\n— Page 2 —\n\nTwo");
  });
});

describe("hasText", () => {
  it("is false only when every page is blank", () => {
    expect(hasText(["", "  \n"])).toBe(false);
    expect(hasText(["", "a"])).toBe(true);
    expect(hasText([])).toBe(false);
  });
});

describe("textName", () => {
  it("keeps the name with a .txt extension", () => {
    expect(textName("Contrato firmado.pdf")).toBe("Contrato firmado.txt");
  });
});
