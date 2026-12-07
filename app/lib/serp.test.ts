import { describe, expect, it } from "vitest";
import { serpEllipsis, serpFit, serpRules, textWidth } from "./serp";

describe("textWidth", () => {
  it("measures text like Arial", () => {
    expect(textWidth("iiii", 20)).toBe(18);
    expect(textWidth("WWWW", 20)).toBe(76);
    expect(textWidth("Ñandú", 20)).toBe(textWidth("Nandu", 20));
    expect(textWidth("日本", 20)).toBe(40);
  });

  it("stays within a few pixels of Arial in a browser", () => {
    expect(textWidth("Lili Pink | Ropa interior, pijamas y fajas para mujer en Colombia", 20)).toBe(562);
    expect(textWidth("Tienda oficial: lentes, filtros y trípodes para fotografía digital", 20)).toBe(526);
  });
});

describe("serpFit", () => {
  it("keeps titles that fit in Google's 600 px, whatever their length in characters", () => {
    expect(serpFit("title", "Tienda oficial: lentes, filtros y trípodes para fotografía digital")).toMatchObject({ chars: 66, pixels: 526, status: "good" });
    expect(serpFit("title", "Lili Pink | Ropa interior, pijamas y fajas para mujer en Colombia")).toMatchObject({ chars: 65, status: "good" });
  });

  it("cuts long text at the last whole word that fits, like Google", () => {
    const fit = serpFit("title", "Zapatillas Nike Air Max para mujer y hombre | Envío gratis a todo el Perú");
    expect(fit.status).toBe("long");
    expect(fit.pixels).toBeGreaterThan(serpRules.title.pixels);
    expect(fit.shown).toBe(`Zapatillas Nike Air Max para mujer y hombre | Envío gratis a todo${serpEllipsis}`);
    expect(textWidth(fit.shown, serpRules.title.size)).toBeLessThanOrEqual(serpRules.title.pixels);
  });

  it("cuts a single long word by characters", () => {
    const fit = serpFit("title", "W".repeat(40));
    expect(fit.status).toBe("long");
    expect(fit.shown.endsWith(serpEllipsis)).toBe(true);
    expect(textWidth(fit.shown, serpRules.title.size)).toBeLessThanOrEqual(serpRules.title.pixels);
  });

  it("flags empty and short text, and collapses spaces", () => {
    expect(serpFit("title", "  ")).toMatchObject({ status: "empty", chars: 0, shown: "" });
    expect(serpFit("title", "Inicio")).toMatchObject({ status: "short", chars: 6 });
    expect(serpFit("description", "Envío gratis.")).toMatchObject({ status: "short" });
    expect(serpFit("description", " Pasa documentos PDF a .docx editable y Word a PDF  directamente en tu navegador, rápido y privado. ")).toMatchObject({
      status: "good",
      chars: 97,
      text: "Pasa documentos PDF a .docx editable y Word a PDF directamente en tu navegador, rápido y privado.",
    });
    expect(serpFit("description", "Texto ".repeat(40)).status).toBe("long");
  });
});
