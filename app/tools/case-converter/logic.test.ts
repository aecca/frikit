import { describe, expect, it } from "vitest";
import { convertCase } from "./logic";

describe("convertCase", () => {
  it("changes everything to upper or lower case, accents included", () => {
    expect(convertCase("Ñandú está aquí", "upper", "es")).toBe("ÑANDÚ ESTÁ AQUÍ");
    expect(convertCase("ÁRBOL Y ÑU", "lower", "es")).toBe("árbol y ñu");
  });

  it("starts every sentence with a capital, even after ¿ and ¡", () => {
    expect(convertCase("HOLA. ¿QUÉ TAL? ¡BIEN!\nnueva línea", "sentence", "es")).toBe(
      "Hola. ¿Qué tal? ¡Bien!\nNueva línea",
    );
  });

  it("capitalizes each word", () => {
    expect(convertCase("el SEÑOR de los anillos (edición única)", "words", "es")).toBe(
      "El Señor De Los Anillos (Edición Única)",
    );
  });
});
