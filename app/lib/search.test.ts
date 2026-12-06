import { describe, expect, it } from "vitest";
import { matchesAll, normalize, queryWords } from "./search";

describe("search", () => {
  it("ignores accents and case", () => {
    expect(normalize("Válidar RÚC Ação")).toBe("validar ruc acao");
  });

  it("needs every word to match", () => {
    const search = normalize("Contador de palabras caracteres");
    expect(matchesAll(search, queryWords("PALABRAS contador"))).toBe(true);
    expect(matchesAll(search, queryWords("palabras pdf"))).toBe(false);
  });

  it("matches everything with an empty query", () => {
    expect(matchesAll("anything", queryWords("   "))).toBe(true);
  });
});
