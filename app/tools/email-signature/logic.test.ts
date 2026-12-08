import { describe, expect, it } from "vitest";
import { buildSignatureHtml, buildUtmUrl, readSignature } from "./logic";

describe("email-signature and UTM builder logic", () => {
  it("generates Gmail/Outlook-safe inline HTML table signature with escaped values", () => {
    const html = buildSignatureHtml({
      fullName: "Ana <López>",
      role: "Directora Comercial",
      company: "Soluciones SAC",
      email: "ana@soluciones.pe",
      phone: "+51 999 000 111",
      website: "frikit.app",
      linkedin: "linkedin.com/in/analopez",
      accentHex: "#ea580c",
      layout: "bar",
    });
    expect(html).toContain("<table");
    expect(html).toContain("Ana &lt;López&gt;");
    expect(html).toContain("https://frikit.app");
  });

  it("builds valid UTM tracking URLs preserving existing query parameters", () => {
    const url = buildUtmUrl({
      baseUrl: "frikit.app/pdf-a-word?ref=home",
      source: "whatsapp",
      medium: "social",
      campaign: "lanzamiento_q4",
      content: "boton_header",
    });
    expect(url).toBe("https://frikit.app/pdf-a-word?ref=home&utm_source=whatsapp&utm_medium=social&utm_campaign=lanzamiento_q4&utm_content=boton_header");
  });
});

describe("saved signature", () => {
  it("reads back the signature and fixes what is broken", () => {
    expect(readSignature(null)).toBeNull();
    expect(readSignature("Ana")).toBeNull();
    expect(readSignature({ fullName: "Ana López", role: 3, email: "ana@ejemplo.pe", accentHex: "red", layout: "poster" })).toEqual({
      fullName: "Ana López",
      role: "",
      company: "",
      email: "ana@ejemplo.pe",
      phone: "",
      website: "",
      linkedin: "",
      accentHex: "#ea580c",
      layout: "bar",
    });
    expect(readSignature({ fullName: "Ana", accentHex: "#1D4ED8", layout: "card" })).toMatchObject({ accentHex: "#1D4ED8", layout: "card" });
  });
});
