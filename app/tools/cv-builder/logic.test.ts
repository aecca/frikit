import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { bulletItems, type CvData, cvFileName, emptyCv, generateCvPdf, isBlankCv, listItems, readCv } from "./logic";

const labels = {
  title: "Currículum",
  summary: "Perfil profesional",
  experience: "Experiencia laboral",
  education: "Educación",
  skills: "Habilidades",
  languages: "Idiomas",
};

const cv: CvData = {
  ...emptyCv,
  fullName: "José Núñez Peña",
  headline: "Analista de datos “senior” — finanzas",
  email: "jose.nunez@correo.pe",
  phone: "+51 987 654 321",
  location: "Arequipa, Perú",
  website: "linkedin.com/in/jose-nunez",
  summary: "Ocho años armando reportes para bancos.\n\nManejo presupuestos de € 40.000 al año.",
  skills: "SQL, Python, Power BI",
  languages: "Español (nativo), Inglés (C1, TOEFL)",
  experience: [
    {
      id: "e1",
      role: "Analista senior",
      company: "Caja Arequipa",
      period: "2021 – actualidad",
      highlights: "- Bajé el cierre mensual de 5 a 2 días.\n• Armé el tablero de cobranzas.",
    },
  ],
  education: [
    { id: "d1", degree: "Maestría en Finanzas", school: "Universidad del Pacífico", period: "2019 – 2021" },
    { id: "d2", degree: "Ingeniería Industrial", school: "UNSA", period: "2012 – 2017" },
  ],
};

type Piece = { text: string; x: number; y: number; right: number; page: number };

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await task.promise;
  const pieces: Piece[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const [, , , , x, y]: number[] = item.transform;
      pieces.push({ text: item.str, x, y, right: x + item.width, page: number });
    }
  }
  const info = await pdf.getMetadata();
  await task.destroy();
  return { pages: pdf.numPages, pieces, text: pieces.map((piece) => piece.text).join("\n"), info: info.info as Record<string, unknown> };
}

describe("generateCvPdf", () => {
  it("writes every section as selectable text without losing characters", async () => {
    const { text, info } = await readPdf(await generateCvPdf(cv, labels, "es"));
    for (const expected of [
      "José Núñez Peña",
      "Analista de datos “senior” — finanzas",
      "jose.nunez@correo.pe · +51 987 654 321 · Arequipa, Perú · linkedin.com/in/jose-nunez",
      "PERFIL PROFESIONAL",
      "Manejo presupuestos de € 40.000 al año.",
      "EXPERIENCIA LABORAL",
      "2021 – actualidad",
      "Bajé el cierre mensual de 5 a 2 días.",
      "Armé el tablero de cobranzas.",
      "EDUCACIÓN",
      "Maestría en Finanzas",
      "Ingeniería Industrial",
      "UNSA",
      "SQL · Python · Power BI",
      "Español (nativo) · Inglés (C1, TOEFL)",
    ]) {
      expect(text).toContain(expected);
    }
    expect(text.match(/•/g)).toHaveLength(2);
    expect(info.Title).toBe("José Núñez Peña");
    expect(info.Language).toBe("es");
  });

  it("prints nothing made up when the CV is empty", async () => {
    const { text, info } = await readPdf(await generateCvPdf(emptyCv, labels, "es"));
    expect(text).toBe("");
    expect(info.Title).toBe("Currículum");
  });

  it("keeps long names, roles and links inside the page and away from the dates", async () => {
    const long: CvData = {
      ...cv,
      fullName: "María de los Ángeles Fernández-Villavicencio de la Torre y Rodríguez",
      website: "https://www.ejemplo-de-portafolio-personal-muy-largo.pe/proyectos/analitica-de-datos-financieros/2026",
      experience: [
        {
          id: "e1",
          role: "Jefa de planeamiento financiero, control de gestión y analítica avanzada para banca minorista",
          company: "Caja Municipal de Ahorro y Crédito de Arequipa",
          period: "enero 2021 – actualidad",
          highlights: "",
        },
      ],
    };
    const { pieces } = await readPdf(await generateCvPdf(long, labels, "es"));
    for (const piece of pieces) {
      expect(piece.x).toBeGreaterThanOrEqual(47.9);
      expect(piece.right).toBeLessThanOrEqual(595.28 - 47.9);
    }
    const period = pieces.find((piece) => piece.text === "enero 2021 – actualidad");
    const sameLine = pieces.filter((piece) => period && piece !== period && Math.abs(piece.y - period.y) < 1);
    expect(sameLine.length).toBeGreaterThan(0);
    for (const piece of sameLine) expect(piece.right).toBeLessThan(period?.x ?? 0);
  });

  it("flows onto more pages when the content does not fit", async () => {
    const busy: CvData = {
      ...cv,
      experience: Array.from({ length: 14 }, (_, index) => ({
        id: `e${index}`,
        role: `Puesto ${index + 1}`,
        company: "Empresa",
        period: "2020 – 2021",
        highlights: "Logro uno con bastante detalle para ocupar espacio.\nLogro dos.\nLogro tres.",
      })),
    };
    const { pages, pieces } = await readPdf(await generateCvPdf(busy, labels, "es"));
    expect(pages).toBeGreaterThan(1);
    for (const piece of pieces) expect(piece.y).toBeGreaterThanOrEqual(47.9);
    expect(pieces.some((piece) => piece.text === "Puesto 14")).toBe(true);
  });
});

describe("cv helpers", () => {
  it("names the file after the person without accents", () => {
    expect(cvFileName("José Núñez Peña", "cv")).toBe("cv-jose-nunez-pena.pdf");
    expect(cvFileName("  ", "cv")).toBe("cv.pdf");
    expect(cvFileName("山田 太郎", "resume")).toBe("resume.pdf");
  });

  it("splits lists by commas outside parentheses and by lines", () => {
    expect(listItems("Español (nativo), Inglés (C1, TOEFL)\nPortugués ,, ")).toEqual(["Español (nativo)", "Inglés (C1, TOEFL)", "Portugués"]);
    expect(bulletItems("- uno\n• dos\n\n   * tres  \n")).toEqual(["uno", "dos", "tres"]);
  });

  it("reads a saved draft and ignores anything broken", () => {
    expect(readCv(null)).toEqual(emptyCv);
    expect(readCv({ style: "neón", accent: "rosa", fullName: 7, experience: [{ role: "Contadora" }], education: "x" })).toEqual({
      ...emptyCv,
      experience: [{ id: "experience-0", role: "Contadora", company: "", period: "", highlights: "" }],
    });
    expect(readCv(JSON.parse(JSON.stringify(cv)))).toEqual(cv);
  });

  it("knows when nothing was written", () => {
    expect(isBlankCv(emptyCv)).toBe(true);
    expect(isBlankCv({ ...emptyCv, education: [{ ...emptyCv.education[0], school: "UNSA" }] })).toBe(false);
  });
});
