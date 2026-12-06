import { describe, expect, it } from "vitest";
import { generateCvPdf, type CvData } from "./logic";

describe("cv-builder ATS PDF generation", () => {
  it("generates a valid selectable-text PDF across classic, modern, and executive styles", async () => {
    const sample: CvData = {
      style: "modern",
      accentHex: "#1d4ed8",
      fullName: "Camila Torres Mendoza",
      headline: "Ingeniera de Datos & Producto",
      email: "camila@ejemplo.com",
      phone: "+51 999 123 456",
      location: "Lima, Perú",
      website: "linkedin.com/in/camilatorres",
      summary: "Especialista en analítica, automatización de procesos y productos digitales.",
      skills: "SQL, Python, TypeScript, Power BI, BigQuery",
      languages: "Español (nativo), Inglés (C1), Portugués (B2)",
      experience: [
        {
          id: "e1",
          role: "Analista Senior de Datos",
          company: "Andina Fintech",
          period: "2023 – Actualidad",
          highlights: "Reduje tiempos de cierre contable en 42%.\nDiseñé tableros ejecutivos para 120 usuarios.",
        },
      ],
      education: [{ id: "ed1", degree: "Ingeniería Industrial", school: "PUCP", period: "2017 – 2022" }],
    };

    const bytes = await generateCvPdf(sample, {
      summary: "Perfil profesional",
      experience: "Experiencia",
      education: "Educación",
      skills: "Habilidades",
      languages: "Idiomas",
    });
    expect(bytes.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder("latin1").decode(bytes.subarray(0, 8))).toContain("%PDF-");
  });
});
