import { describe, expect, it } from "vitest";
import { sanitizeAskQuery } from "./analytics";

describe("privacy-safe analytics sanitizer", () => {
  it("normalizes genuine feature requests", () => {
    expect(sanitizeAskQuery("  Convertir EPUB a PDF  ")).toBe("convertir epub a pdf");
    expect(sanitizeAskQuery("Firmar xml con certificado")).toBe("firmar xml con certificado");
  });

  it("strips emails, URLs, file paths, and long numbers (RUC/DNI/phones) before logging", () => {
    expect(sanitizeAskQuery("validar 20100047218 por favor")).toBe("validar por favor");
    expect(sanitizeAskQuery("enviar a juan@empresa.pe rapido")).toBe("enviar a rapido");
    expect(sanitizeAskQuery("descargar https://ejemplo.com/doc.pdf")).toBe("descargar");
    expect(sanitizeAskQuery("abrir /Users/juan/secreto.pdf")).toBe("abrir");
  });

  it("rejects queries that are purely sensitive data, too short, or overly long", () => {
    expect(sanitizeAskQuery("20100047218")).toBeNull();
    expect(sanitizeAskQuery("user@example.com")).toBeNull();
    expect(sanitizeAskQuery("a")).toBeNull();
    expect(sanitizeAskQuery("x".repeat(95))).toBeNull();
  });
});
