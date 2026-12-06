import { describe, expect, it } from "vitest";
import { hasText, joinPages, textName } from "./logic";

describe("joinPages", () => {
  it("returns a single page as it is", () => {
    expect(joinPages(["Hola\n\nmundo"], "Página")).toBe("Hola\n\nmundo");
  });

  it("marks where each page starts with the given word", () => {
    expect(joinPages(["Uno", "", "Tres"], "Página")).toBe("— Página 1 —\n\nUno\n\n— Página 2 —\n\n— Página 3 —\n\nTres");
    expect(joinPages(["One", "Two"], "Page")).toBe("— Page 1 —\n\nOne\n\n— Page 2 —\n\nTwo");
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
