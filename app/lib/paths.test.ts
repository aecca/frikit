import { describe, expect, it } from "vitest";
import { categoryAlternates, categoryFromPath, categoryPath, findCategory, homePath, langFromPath, langFromRequest, toolPath } from "./paths";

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

  it("builds and resolves localized category paths", () => {
    expect(categoryPath("es", "images")).toBe("/imagenes");
    expect(categoryPath("pt", "images")).toBe("/pt/imagens");
    expect(categoryPath("en", "images")).toBe("/en/images");
    expect(categoryAlternates("pdf")).toEqual({ es: "/pdf", pt: "/pt/pdf", en: "/en/pdf" });
    expect(findCategory("es", "video-y-audio")).toBe("media");
    expect(categoryFromPath("pt", "/pt/programacao.data")).toBe("dev");
    expect(categoryFromPath("en", "/en/pdf-to-jpg")).toBeUndefined();
  });
});
