import { describe, expect, it } from "vitest";
import { instantAnswer } from "./instant";

const es = (query: string) => instantAnswer(query, "es", "es-AR", Date.UTC(2026, 11, 6, 15, 30));

describe("instantAnswer", () => {
  it("makes a fresh uuid or password from one word", () => {
    expect(es("uuid")).toMatchObject({ tool: "uuid-generator", fresh: true });
    expect(es("generar uuid")?.value).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(es("contraseña segura")?.value).toHaveLength(16);
    expect(instantAnswer("strong password", "en", "en-US")?.tool).toBe("password-generator");
    expect(es("uuid de un pedido")).toBeNull();
  });

  it("works out a percentage", () => {
    expect(es("15% de 230")).toMatchObject({ tool: "percentage", value: "34,5" });
    expect(instantAnswer("15 % of 230", "en", "en-US")?.value).toBe("34.5");
    expect(instantAnswer("20% do 1.500", "pt", "pt-BR")?.value).toBe("300");
  });

  it("reads and writes roman numerals", () => {
    expect(es("2026 en romanos")?.value).toBe("MMXXVI");
    expect(instantAnswer("2026 in roman numerals", "en", "en-US")?.value).toBe("MMXXVI");
    expect(instantAnswer("2026 em romanos", "pt", "pt-BR")?.value).toBe("MMXXVI");
    expect(es("XIV")?.value).toBe("14");
    expect(es("MIX")?.value).toBe("1009");
    expect(es("mix")).toBeNull();
    expect(es("5000 en romanos")).toBeNull();
  });

  it("spells a number", () => {
    expect(es("1234 en letras")?.value).toBe("mil doscientos treinta y cuatro");
    expect(instantAnswer("21 por extenso", "pt", "pt-BR")?.value).toBe("vinte e um");
    expect(instantAnswer("42 in words", "en", "en-US")?.value).toBe("forty-two");
  });

  it("converts a color", () => {
    expect(es("#ff6600")).toMatchObject({ tool: "color-converter", value: "#ff6600", swatch: "#ff6600" });
    expect(es("rgb(255, 102, 0)")?.value).toBe("#ff6600");
  });

  it("reads a timestamp and tells the current one", () => {
    expect(es("1733500000")).toMatchObject({ tool: "timestamp-converter", detail: "2024-12-06T15:46:40.000Z" });
    expect(es("timestamp")).toMatchObject({ value: String(Date.UTC(2026, 11, 6, 15, 30) / 1000), fresh: true });
  });

  it("makes a qr code and base64", () => {
    expect(es("qr https://frikit.app")).toMatchObject({ tool: "qr-code", value: "https://frikit.app" });
    expect(es("qr https://frikit.app")?.qr).toContain("<svg");
    expect(es("base64 hola ñandú")?.value).toBe("aG9sYSDDsWFuZMO6");
  });

  it("stays quiet for ordinary requests", () => {
    expect(es("comprimir un pdf")).toBeNull();
    expect(es("u")).toBeNull();
  });
});
