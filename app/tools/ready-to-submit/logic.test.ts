import { describe, expect, test } from "vitest";
import {
  blankCustom,
  compressionFloor,
  defaultProcedure,
  formatNames,
  formatSize,
  type InputFile,
  isMet,
  outputIssues,
  packZips,
  photoCrop,
  photoSize,
  plainName,
  planDocuments,
  readCustom,
  requirementsOf,
  setIssues,
  sourceLabels,
  uniqueNames,
  zipRoom,
} from "./logic";
import { procedureIds, procedures } from "./procedures";

function files(...names: string[]): InputFile[] {
  return names.map((name, index) => ({ id: String(index + 1), name, type: "", size: 1000 }));
}

describe("planning the files for a procedure", () => {
  test("joins photos and PDFs into the one PDF the refund form takes", () => {
    const plan = planDocuments(procedures["pe-sunat-devolucion"], files("anexo.pdf", "pagina1.jpg", "pagina2.jpg", "recibo.pdf"));
    expect(plan.joined).toBe("single");
    expect(plan.documents).toEqual([
      {
        kind: "pdf",
        parts: [
          { kind: "pdf", id: "1" },
          { kind: "image", id: "2" },
          { kind: "image", id: "3" },
          { kind: "pdf", id: "4" },
        ],
        name: null,
      },
    ]);
  });

  test("keeps the formats a procedure takes and turns other photos into JPG", () => {
    const plan = planDocuments(procedures["pe-sunat-mesa-partes"], files("foto.png", "scan.jpg", "carta.docx", "video.mp4"));
    expect(plan.documents).toEqual([
      { kind: "image", id: "1", convert: true, name: "foto.jpg" },
      { kind: "image", id: "2", convert: false, name: "scan.jpg" },
      { kind: "file", id: "3", name: "carta.docx" },
    ]);
    expect(plan.rejected).toEqual([{ id: "4", name: "video.mp4", reason: "format" }]);
  });

  test("puts photos for a PDF-only procedure in one PDF and joins PDFs only when there are too many", () => {
    expect(planDocuments(procedures["mx-condusef-queja"], files("a.pdf", "b.pdf", "c.pdf")).joined).toBeNull();
    const three = planDocuments(procedures["mx-condusef-queja"], files("a.pdf", "b.pdf", "c.jpg", "d.jpg"));
    expect(three.documents).toHaveLength(3);
    expect(three.joined).toBeNull();
    const more = planDocuments(procedures["mx-condusef-queja"], files("a.pdf", "b.pdf", "c.jpg", "d.jpg", "e.pdf"));
    expect(more.joined).toBe("count");
    expect(more.documents).toEqual([
      { kind: "pdf", parts: [{ kind: "pdf", id: "1" }], name: "a.pdf" },
      { kind: "pdf", parts: [{ kind: "pdf", id: "2" }], name: "b.pdf" },
      {
        kind: "pdf",
        parts: [
          { kind: "image", id: "3" },
          { kind: "image", id: "4" },
          { kind: "pdf", id: "5" },
        ],
        name: null,
      },
    ]);
    const scans = planDocuments(procedures["cl-migraciones-residencia"], files("hoja1.jpeg", "hoja2.heic"));
    expect(scans.documents).toEqual([
      {
        kind: "pdf",
        parts: [
          { kind: "image", id: "1" },
          { kind: "image", id: "2" },
        ],
        name: null,
      },
    ]);
  });

  test("keeps each document apart where mixing them gets a filing rejected", () => {
    const receita = planDocuments(procedures["br-receita-ecac"], files("rg.jpg", "cpf.jpg"));
    expect(receita.documents).toEqual([
      { kind: "pdf", parts: [{ kind: "image", id: "1" }], name: "rg.pdf" },
      { kind: "pdf", parts: [{ kind: "image", id: "2" }], name: "cpf.pdf" },
    ]);
    const many = planDocuments(procedures["br-receita-ecac"], files(...Array.from({ length: 15 }, (_, index) => `d${index}.pdf`)));
    expect(many.joined).toBeNull();
    expect(many.documents).toHaveLength(15);
  });

  test("keeps court filings apart and turns photos into one PDF", () => {
    const plan = planDocuments(procedures["pe-pj-mesa-partes"], files("escrito.pdf", "anexo1.pdf", "hoja1.jpg", "hoja2.jpg"));
    expect(plan.joined).toBeNull();
    expect(plan.documents).toEqual([
      { kind: "pdf", parts: [{ kind: "pdf", id: "1" }], name: "escrito.pdf" },
      { kind: "pdf", parts: [{ kind: "pdf", id: "2" }], name: "anexo1.pdf" },
      {
        kind: "pdf",
        parts: [
          { kind: "image", id: "3" },
          { kind: "image", id: "4" },
        ],
        name: null,
      },
    ]);
  });

  test("takes one photo for a photo procedure", () => {
    const plan = planDocuments(procedures["pe-sunedu-foto"], files("dni.pdf", "cara.png", "otra.jpg"));
    expect(plan.documents).toEqual([{ kind: "photo", id: "2", name: "cara-240x288.jpg" }]);
    expect(plan.rejected).toEqual([
      { id: "1", name: "dni.pdf", reason: "notPhoto" },
      { id: "3", name: "otra.jpg", reason: "onePhoto" },
    ]);
    expect(planDocuments(procedures["us-visa-foto"], files("cara.png")).documents).toEqual([{ kind: "photo", id: "1", name: "cara.jpg" }]);
  });
});

describe("checking the prepared files", () => {
  const sunedu = procedures["pe-sunedu-foto"];

  test("checks the exact photo size and weight", () => {
    expect(outputIssues(sunedu, { name: "a.jpg", kind: "photo", size: 30_000, width: 240, height: 288 })).toEqual([]);
    expect(outputIssues(sunedu, { name: "a.jpg", kind: "photo", size: 50_001, width: 240, height: 288 })).toEqual([
      { kind: "photoMax", limit: { value: 50, unit: "KB" } },
    ]);
    expect(outputIssues(sunedu, { name: "a.jpg", kind: "photo", size: 4_000, width: 240, height: 288 })).toEqual([
      { kind: "photoMin", limit: { value: 4, unit: "KB" } },
    ]);
    expect(outputIssues(sunedu, { name: "a.jpg", kind: "photo", size: 30_000, width: 300, height: 400 })).toEqual([
      { kind: "photoSize", width: 240, height: 288 },
    ]);
  });

  test("checks the square size, weight and compression of the visa photo", () => {
    const visa = procedures["us-visa-foto"];
    const photo = (size: number, width: number, height = width) => ({ name: "a.jpg", kind: "photo" as const, size, width, height });
    expect(outputIssues(visa, photo(100_000, 600))).toEqual([]);
    expect(outputIssues(visa, photo(230_000, 1200))).toEqual([]);
    expect(outputIssues(visa, photo(240_001, 600))).toEqual([{ kind: "photoMax", limit: { value: 240, unit: "KB" } }]);
    expect(outputIssues(visa, photo(53_999, 600))).toEqual([{ kind: "compression", ratio: 20 }]);
    expect(outputIssues(visa, photo(100_000, 600, 700))).toEqual([{ kind: "photoSquare", min: 600, max: 1200 }]);
    expect(outputIssues(visa, photo(200_000, 1300))).toEqual([
      { kind: "photoSquare", min: 600, max: 1200 },
      { kind: "compression", ratio: 20 },
    ]);
    expect(compressionFloor({ width: 600, height: 600 }, 20)).toBe(54_000);
    expect(compressionFloor({ width: 1200, height: 1200 }, 20)).toBe(216_000);
  });

  test("checks the 30 MB the court filing desk takes in all", () => {
    const court = procedures["pe-pj-mesa-partes"];
    const pdf = (size: number) => ({ name: "a.pdf", kind: "pdf" as const, size });
    expect(setIssues(court, [pdf(20_000_000), pdf(10_000_000)])).toEqual([]);
    expect(setIssues(court, [pdf(20_000_000), pdf(10_000_001)])).toEqual([{ kind: "total", limit: { value: 30, unit: "MB" } }]);
    expect(outputIssues(court, { name: "foto.jpg", kind: "image", size: 1 })).toEqual([{ kind: "format" }]);
  });

  test("checks names, counts and totals", () => {
    const receita = procedures["br-receita-ecac"];
    expect(outputIssues(receita, { name: "Declaração de renda-2025.pdf", kind: "pdf", size: 1 })).toEqual([{ kind: "name" }]);
    expect(plainName("Declaração de renda-2025.pdf", "documento")).toBe("Declaracao_de_renda_2025.pdf");
    expect(plainName("ñ.pdf", "documento")).toBe("n.pdf");
    expect(plainName("¿?.pdf", "documento")).toBe("documento.pdf");
    const fifteen = Array.from({ length: 15 }, (_, index) => ({ name: `d${index}.pdf`, kind: "pdf" as const, size: 1 }));
    expect(setIssues(receita, fifteen)).toEqual([{ kind: "files", limit: 14 }]);
    const visa = procedures["co-visa-documentos"];
    expect(setIssues(visa, [{ name: "a.pdf", kind: "pdf", size: 5_000_000 }])).toEqual([]);
    expect(setIssues(visa, [{ name: "a.pdf", kind: "pdf", size: 5_000_001 }])).toEqual([{ kind: "total", limit: { value: 5, unit: "MB" } }]);
    expect(outputIssues(procedures["mx-sat-devolucion"], { name: "documentos.zip", kind: "zip", size: 4_000_001 })).toEqual([
      { kind: "zip", limit: { value: 4, unit: "MB" } },
    ]);
  });

  test("never names two files the same", () => {
    expect(uniqueNames(["a.pdf", "A.pdf", "b.pdf", "a.pdf"])).toEqual(["a.pdf", "A-2.pdf", "b.pdf", "a-3.pdf"]);
    expect(uniqueNames(["a.pdf", "a.pdf"], "_")).toEqual(["a.pdf", "a_2.pdf"]);
  });
});

describe("ZIP files and photos", () => {
  test("packs PDFs into as few ZIP files under the limit as it can", () => {
    const pdfs = [
      { name: "a.pdf", size: 3_000_000 },
      { name: "b.pdf", size: 2_500_000 },
      { name: "c.pdf", size: 900_000 },
      { name: "d.pdf", size: 500_000 },
    ];
    expect(packZips(pdfs, 4_000_000)).toEqual([
      [0, 2],
      [1, 3],
    ]);
    expect(packZips([{ name: "big.pdf", size: 5_000_000 }], 4_000_000)).toEqual([[0]]);
    expect(zipRoom("a.pdf", 4_000_000)).toBe(3_999_892);
  });

  test("crops a photo to the asked shape, keeping more of the top", () => {
    expect(photoCrop(3000, 4000, [5, 6])).toEqual({ x: 0, y: 100, width: 3000, height: 3600 });
    expect(photoCrop(4000, 3000, [3, 4])).toEqual({ x: 875, y: 0, width: 2250, height: 3000 });
    expect(photoSize({ width: 2250, height: 3000 }, procedures["co-visa-foto"].photo!)).toEqual({ width: 900, height: 1200 });
    expect(photoSize({ width: 600, height: 800 }, procedures["co-visa-foto"].photo!)).toEqual({ width: 600, height: 800 });
    expect(photoSize({ width: 3000, height: 3600 }, procedures["pe-sunedu-foto"].photo!)).toEqual({ width: 240, height: 288 });
  });

  test("makes the visa photo the smallest square it takes", () => {
    const visa = procedures["us-visa-foto"].photo!;
    expect(photoCrop(3000, 4000, visa.ratio)).toEqual({ x: 0, y: 250, width: 3000, height: 3000 });
    expect(photoSize({ width: 3000, height: 3000 }, visa)).toEqual({ width: 600, height: 600 });
    expect(photoSize({ width: 450, height: 450 }, visa)).toEqual({ width: 600, height: 600 });
  });

  test("never rounds a size down to the limit", () => {
    expect(formatSize(2_000_000, "es")).toBe("2 MB");
    expect(formatSize(2_000_001, "es")).toBe("2,1 MB");
    expect(formatSize(50_000, "es")).toBe("50 KB");
    expect(formatSize(50_001, "es")).toBe("50,1 KB");
    expect(formatSize(13_011, "es")).toBe("13,1 KB");
    expect(formatSize(495_001, "es")).toBe("496 KB");
    expect(formatSize(4_500, "en")).toBe("4.5 KB");
  });
});

describe("showing what each procedure asks", () => {
  test("lists the photo rules before the size rules", () => {
    expect(requirementsOf(procedures["pe-sunedu-foto"]).map((requirement) => requirement.kind)).toEqual(["formats", "photoPixels", "photoWeight", "dpi"]);
    expect(requirementsOf(procedures["co-visa-foto"]).map((requirement) => requirement.kind)).toEqual(["formats", "photoRatio", "photoWeight"]);
    expect(requirementsOf(procedures["br-receita-ecac"]).map((requirement) => requirement.kind)).toEqual([
      "formats",
      "perFile",
      "files",
      "total",
      "plainNames",
    ]);
    expect(requirementsOf(procedures["mx-sat-devolucion"]).map((requirement) => requirement.kind)).toEqual(["formats", "zip"]);
    expect(requirementsOf(procedures["us-visa-foto"])).toEqual([
      { kind: "formats", formats: ["jpg", "jpeg"] },
      { kind: "photoSquare", min: 600, max: 1200 },
      { kind: "photoWeight", min: undefined, max: { value: 240, unit: "KB" } },
      { kind: "compression", ratio: 20 },
    ]);
    expect(requirementsOf(procedures["pe-pj-mesa-partes"]).map((requirement) => requirement.kind)).toEqual(["formats", "total"]);
  });

  test("marks the visa photo rules from what each file breaks", () => {
    const visa = procedures["us-visa-foto"];
    const outputs = [{ name: "a.jpg", kind: "photo" as const, size: 50_000, width: 600, height: 600 }];
    const issues = outputs.flatMap((output) => outputIssues(visa, output));
    const met = Object.fromEntries(requirementsOf(visa).map((requirement) => [requirement.kind, isMet(requirement, outputs, issues, [])]));
    expect(met).toEqual({ formats: true, photoSquare: true, photoWeight: true, compression: false });
  });

  test("marks a rule as met only when no file breaks it", () => {
    const procedure = procedures["br-receita-ecac"];
    const outputs = [
      { name: "Declaração 1.pdf", size: 16_000_000, kind: "pdf" as const },
      { name: "recibo.pdf", size: 1_000_000, kind: "pdf" as const },
    ];
    const issues = outputs.flatMap((output) => outputIssues(procedure, output));
    const set = setIssues(procedure, outputs);
    const met = Object.fromEntries(requirementsOf(procedure).map((requirement) => [requirement.kind, isMet(requirement, outputs, issues, set)]));
    expect(met).toEqual({ formats: true, perFile: false, files: true, total: true, plainNames: false });
    const refund = procedures["pe-sunat-devolucion"];
    const two = [outputs[1], outputs[1]];
    expect(isMet({ kind: "single" }, two, [], setIssues(refund, two))).toBe(false);
  });

  test("names formats the way people know them", () => {
    expect(formatNames(procedures["pe-sunat-mesa-partes"].formats)).toEqual(["PDF", "Word", "Excel", "PowerPoint", "JPG", "XML", "TXT", "XPLE"]);
    expect(formatNames(procedures["ar-arca-presentaciones"].formats)).toEqual(["PDF", "Word", "Excel", "JPG", "PNG", "BMP", "GIF", "TIFF", "DWF"]);
  });

  test("shows each official source by its site", () => {
    expect(sourceLabels(procedures["pe-sunat-mesa-partes"].sources)).toEqual(["sunat.gob.pe"]);
    expect(sourceLabels(procedures["mx-condusef-queja"].sources)).toEqual(["condusef.gob.mx", "condusef.gob.mx (2)"]);
    expect(sourceLabels(procedures["br-receita-ecac"].sources)).toEqual(["gov.br", "gov.br (2)", "fazenda.gov.br"]);
    expect(sourceLabels(procedures["ar-arca-presentaciones"].sources)).toEqual(["afip.gob.ar", "afip.gob.ar (2)", "afip.gob.ar (3)"]);
    expect(sourceLabels(procedures["pe-pj-mesa-partes"].sources)).toEqual(["pj.gob.pe", "busquedas.elperuano.pe"]);
    expect(sourceLabels(procedures["us-visa-foto"].sources)).toEqual(["be.usembassy.gov", "pl.usembassy.gov", "govinfo.gov"]);
    for (const id of procedureIds) {
      for (const url of procedures[id].sources) expect(new URL(url).protocol, id).toBe("https:");
    }
  });

  test("starts with a procedure of the visitor's country", () => {
    expect(defaultProcedure("MX", "es")).toBe("mx-sat-devolucion");
    expect(defaultProcedure("CL", "es")).toBe("cl-migraciones-residencia");
    expect(defaultProcedure("EC", "es")).toBe("pe-sunat-mesa-partes");
    expect(defaultProcedure(null, "pt")).toBe("br-receita-ecac");
  });
});

describe("typing your own requirements", () => {
  const input = (patch: Partial<typeof blankCustom>) => ({ ...blankCustom, ...patch });

  test("starts with a PDF of up to 2 MB", () => {
    expect(readCustom(blankCustom, "es")).toEqual({ rules: { formats: ["pdf"], perFile: { value: 2, unit: "MB" } }, problem: null });
  });

  test("asks for a weight above zero", () => {
    expect(readCustom(input({ weight: "" }), "es")).toEqual({ rules: null, problem: "weight" });
    expect(readCustom(input({ weight: "0" }), "es")).toEqual({ rules: null, problem: "weight" });
    expect(readCustom(input({ weight: "1,5", unit: "KB" }), "es").rules?.perFile).toEqual({ value: 1.5, unit: "KB" });
  });

  test("keeps JPG files at their size when no dimensions are given", () => {
    expect(readCustom(input({ format: "jpg", weight: "500", unit: "KB" }), "es")).toEqual({
      rules: { formats: ["jpg", "jpeg"], perFile: { value: 500, unit: "KB" } },
      problem: null,
    });
  });

  test("crops a photo to the pixels asked", () => {
    const read = readCustom(input({ format: "jpg", weight: "50", unit: "KB", width: "240", height: "288" }), "es");
    expect(read.rules?.photo).toEqual({ ratio: [240, 288], width: 240, height: 288, max: { value: 50, unit: "KB" }, dpi: 300 });
    const plain = readCustom(input({ format: "jpg", width: "600", height: "600", dpi: "" }), "es");
    expect(plain.rules?.photo).toEqual({ ratio: [600, 600], width: 600, height: 600, max: { value: 2, unit: "MB" } });
  });

  test("turns centimeters into pixels at the resolution asked", () => {
    const read = readCustom(input({ format: "jpg", width: "3,5", height: "4,5", measure: "cm", dpi: "300" }), "es");
    expect(read.rules?.photo).toMatchObject({ width: 413, height: 531, dpi: 300 });
    expect(readCustom(input({ format: "jpg", width: "3.5", height: "4.5", measure: "cm", dpi: "300" }), "en").rules?.photo).toMatchObject({
      width: 413,
      height: 531,
    });
    expect(readCustom(input({ format: "jpg", width: "3,5", height: "4,5", measure: "cm", dpi: "" }), "es")).toEqual({ rules: null, problem: "dpi" });
  });

  test("explains dimensions it cannot use", () => {
    expect(readCustom(input({ format: "jpg", width: "240" }), "es")).toEqual({ rules: null, problem: "size" });
    expect(readCustom(input({ format: "jpg", width: "9000", height: "600" }), "es")).toEqual({ rules: null, problem: "pixels" });
    expect(readCustom(input({ format: "jpg", width: "240,5", height: "288" }), "es")).toEqual({ rules: null, problem: "pixels" });
    expect(readCustom(input({ format: "jpg", width: "240", height: "288", dpi: "20" }), "es")).toEqual({ rules: null, problem: "dpi" });
    expect(readCustom(input({ format: "pdf", width: "abc" }), "es").problem).toBeNull();
  });
});
