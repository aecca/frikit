import { describe, expect, it } from "vitest";
import { homePath, langFromPath, langFromRequest, toolPath } from "./paths";

describe("paths", () => {
  it("reads the language from the first segment", () => {
    expect(langFromPath("/")).toBe("es");
    expect(langFromPath("/pt")).toBe("pt");
    expect(langFromPath("/en/word-counter")).toBe("en");
    expect(langFromPath("/pteste")).toBe("es");
  });

  it("reads the language of data requests too", () => {
    const at = (path: string) => langFromRequest(new Request(`http://localhost${path}`));
    expect(at("/_.data")).toBe("es");
    expect(at("/pt.data")).toBe("pt");
    expect(at("/en.data?_routes=home-en")).toBe("en");
    expect(at("/pt/contar-palavras.data")).toBe("pt");
  });

  it("builds paths without a prefix for Spanish", () => {
    expect(homePath("es")).toBe("/");
    expect(homePath("pt")).toBe("/pt");
    expect(toolPath("es", "contar-palabras")).toBe("/contar-palabras");
    expect(toolPath("en", "word-counter")).toBe("/en/word-counter");
  });
});
