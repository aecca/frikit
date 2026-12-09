import { describe, expect, it } from "vitest";
import { readDocx } from "~/lib/docx/read";
import type { Box, SourceDocument, SourceLine, SourcePage, SourceSpan } from "~/lib/mupdf/word";
import { writeDocx } from "./docx";
import { buildWordDocument, type OcrLine, readsAsText } from "./layout";
import type { Block, Paragraph, Table } from "./model";

function span(text: string, x: number, baseline: number, options: Partial<SourceSpan> & { right?: number } = {}): SourceSpan {
  const { right, ...rest } = options;
  const size = rest.size ?? 11;
  return {
    text,
    box: [x, baseline - size * 0.905, right ?? x + text.length * size * 0.5, baseline + size * 0.212],
    baseline,
    size,
    font: "Arial",
    bold: false,
    italic: false,
    mono: false,
    serif: false,
    color: 0,
    ...rest,
  };
}

function line(...spans: SourceSpan[]): SourceLine {
  const box = spans.reduce<Box>(
    (all, item) => [Math.min(all[0], item.box[0]), Math.min(all[1], item.box[1]), Math.max(all[2], item.box[2]), Math.max(all[3], item.box[3])],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  return { box, spans };
}

function page(lines: SourceLine[], extra: Partial<SourcePage> = {}): SourcePage {
  return { width: 595, height: 842, lines, rules: [], fills: [], pictures: [], links: [], needsOcr: false, glyphs: [], dots: [], ...extra };
}

function source(...pages: SourcePage[]): SourceDocument {
  return { title: "", pages };
}

function textOf(block: Block): string {
  if (block.kind === "paragraph") return block.runs.map((run) => run.text).join("");
  if (block.kind === "table") return block.rows.map((row) => row.cells.map((cell) => cell.blocks.map(textOf).join(" ")).join(" | ")).join("\n");
  return "";
}

function paragraphs(blocks: Block[]) {
  return blocks.filter((block): block is Paragraph => block.kind === "paragraph");
}

describe("pdf to word layout", () => {
  it("joins wrapped lines into paragraphs and mends words split by a hyphen", () => {
    const doc = buildWordDocument(
      source(
        page([
          line(span("El informe resume las ventas del año y compara cada trimestre con la em-", 72, 100, { right: 523 })),
          line(span("presa del año anterior para mostrar dónde creció y dónde hace falta un", 72, 114, { right: 523 })),
          line(span("cambio de rumbo.", 72, 128)),
          line(span("Las cifras están en soles e incluyen impuestos salvo que se diga otra", 72, 156, { right: 523 })),
          line(span("cosa.", 72, 170)),
        ]),
      ),
    );

    expect(paragraphs(doc.pages[0].blocks).map(textOf)).toEqual([
      "El informe resume las ventas del año y compara cada trimestre con la empresa del año anterior para mostrar dónde creció y dónde hace falta un cambio de rumbo.",
      "Las cifras están en soles e incluyen impuestos salvo que se diga otra cosa.",
    ]);
  });

  it("turns bullet and numbered lines into Word lists", () => {
    const doc = buildWordDocument(
      source(
        page([
          line(span("Pasos para pedir el reembolso:", 72, 100)),
          line(span("1. Escribe al correo de soporte.", 72, 120)),
          line(span("2. Adjunta la boleta.", 72, 136)),
          line(span("•", 72, 160)),
          line(span("Responde en dos días hábiles.", 100, 160)),
          line(span("•", 72, 176)),
          line(span("Devuelve el dinero en una semana.", 100, 176)),
        ]),
      ),
    );

    const items = paragraphs(doc.pages[0].blocks).filter((block) => block.list);
    expect(items.map((block) => [block.list?.format, textOf(block)])).toEqual([
      ["decimal", "Escribe al correo de soporte."],
      ["decimal", "Adjunta la boleta."],
      ["bullet", "Responde en dos días hábiles."],
      ["bullet", "Devuelve el dinero en una semana."],
    ]);
  });

  it("turns dots drawn beside lines into bullets and keeps hollow ones", () => {
    const doc = buildWordDocument(
      source(
        page(
          [
            line(span("Primer punto de la lista.", 90, 120)),
            line(span("Segundo punto de la lista.", 90, 140)),
            line(span("Un detalle del segundo punto.", 110, 160)),
          ],
          {
            dots: [
              { box: [74, 113, 78, 117], hollow: false, color: 0 },
              { box: [74, 133, 78, 137], hollow: false, color: 0 },
              { box: [96, 153, 100, 157], hollow: true, color: 0 },
            ],
          },
        ),
      ),
    );

    const items = paragraphs(doc.pages[0].blocks).filter((block) => block.list);
    expect(items.map((block) => [block.list?.marker, textOf(block)])).toEqual([
      ["•", "Primer punto de la lista."],
      ["•", "Segundo punto de la lista."],
      ["◦", "Un detalle del segundo punto."],
    ]);
  });

  it("keeps the dots that mark each feature in a column, but not the ones inside a picture", () => {
    const features = ["Freno de estacionamiento electrónico", "Auto Hold", "Frenado autónomo de emergencia", "Control crucero adaptativo"];
    const dots = features.map((_, row) => ({ box: [300, 115 + row * 16, 304, 119 + row * 16] as Box, hollow: false, color: 0 }));
    const lines = features.map((text, row) => line(span(text, 72, 120 + row * 16, { size: 8 })));
    const shown = buildWordDocument(source(page(lines, { dots })));
    expect(shown.pages[0].blocks.map(textOf).join("\n").match(/●/g)).toHaveLength(features.length);

    const pictured = buildWordDocument(source(page(lines, { dots, pictures: [{ box: [280, 100, 330, 190], data: new Uint8Array(), type: "png", figure: true }] })));
    expect(pictured.pages[0].blocks.map(textOf).join("\n")).not.toContain("●");
  });

  it("drops the bullet that OCR reads as a letter or symbol next to a drawn dot", () => {
    const drawn = page([], {
      needsOcr: true,
      dots: [
        { box: [74, 96, 78, 100], hollow: false, color: 0 },
        { box: [94, 116, 98, 120], hollow: true, color: 0 },
      ],
    });
    const ocr: OcrLine[] = [
      { text: "•Alta motivación inicial.", box: [72, 92, 300, 104] },
      { text: "oLuego recorrió las pestañas.", box: [92, 112, 330, 124] },
    ];
    const doc = buildWordDocument(source(drawn), new Map([[0, ocr]]));

    const items = paragraphs(doc.pages[0].blocks).filter((block) => block.list);
    expect(items.map((block) => [block.list?.marker, textOf(block)])).toEqual([
      ["•", "Alta motivación inicial."],
      ["◦", "Luego recorrió las pestañas."],
    ]);
    expect(["Arial", "Calibri"]).toContain(doc.font);
  });

  it("rebuilds a table from aligned columns", () => {
    const rows = [
      ["Producto", "Cantidad", "Precio"],
      ["Polo de algodón", "2", "S/ 79.80"],
      ["Gorra bordada", "1", "S/ 35.00"],
      ["Medias deportivas", "3", "S/ 27.00"],
    ];
    const doc = buildWordDocument(
      source(page(rows.flatMap((cells, index) => [72, 300, 430].map((x, column) => line(span(cells[column], x, 120 + index * 18)))))),
    );

    const table = doc.pages[0].blocks.find((block): block is Table => block.kind === "table");
    expect(table?.columns).toHaveLength(3);
    expect(table && textOf(table).split("\n")).toEqual(rows.map((cells) => cells.join(" | ")));
  });

  it("moves repeated top and bottom lines into the header and footer with page numbers", () => {
    const pages = [1, 2, 3].map((number) =>
      page([
        line(span("Informe anual 2025", 72, 40)),
        line(span(`Contenido de la página ${number}.`, 72, 120)),
        line(span(`Página ${number} de 3`, 72, 810)),
      ]),
    );
    const doc = buildWordDocument(source(...pages));

    expect(doc.header.map(textOf).join(" ")).toContain("Informe anual 2025");
    const fields = paragraphs(doc.footer).flatMap((block) => block.runs.flatMap((run) => (run.field ? [run.field] : [])));
    expect(fields).toEqual(["page", "pages"]);
    expect(doc.pages.map((item) => paragraphs(item.blocks).map(textOf))).toEqual([
      ["Contenido de la página 1."],
      ["Contenido de la página 2."],
      ["Contenido de la página 3."],
    ]);
  });

  it("keeps a top line that changes on each page in the page instead of repeating the first one", () => {
    const pages = [1, 2, 3].map((number) =>
      page([
        line(span(`Memoria - Sección ${number}`, 72, 40)),
        line(span(`Contenido de la sección ${number}.`, 72, 120)),
        line(span(`Página ${number} de 3`, 72, 810)),
      ]),
    );
    const doc = buildWordDocument(source(...pages));

    expect(doc.header.map(textOf).join(" ")).not.toContain("Sección");
    expect(doc.pages.map((item) => paragraphs(item.blocks).map(textOf)[0])).toEqual(["Memoria - Sección 1", "Memoria - Sección 2", "Memoria - Sección 3"]);
    const fields = paragraphs(doc.footer).flatMap((block) => block.runs.flatMap((run) => (run.field ? [run.field] : [])));
    expect(fields).toEqual(["page", "pages"]);
  });

  it("uses the text read with OCR on pages whose text is drawn", () => {
    const drawn = page([], { needsOcr: true });
    const ocr: OcrLine[] = [
      { text: "Resultados del trimestre", box: [72, 90, 300, 108] },
      { text: "Las ventas subieron un doce por ciento.", box: [72, 130, 330, 142] },
    ];
    const doc = buildWordDocument(source(drawn), new Map([[0, ocr]]));

    expect(paragraphs(doc.pages[0].blocks).map(textOf)).toEqual(["Resultados del trimestre", "Las ventas subieron un doce por ciento."]);
  });

  it("leaves out OCR text that sits inside a figure", () => {
    const figure = { box: [72, 200, 400, 400] as Box, data: new Uint8Array([1]), type: "png" as const, figure: true };
    const drawn = page([], { needsOcr: true, pictures: [figure] });
    const ocr: OcrLine[] = [
      { text: "Antes del gráfico.", box: [72, 150, 200, 162] },
      { text: "Etiqueta del eje", box: [100, 300, 200, 312] },
    ];
    const doc = buildWordDocument(source(drawn), new Map([[0, ocr]]));

    expect(doc.pages[0].blocks.map((block) => block.kind)).toEqual(["paragraph", "picture"]);
    expect(paragraphs(doc.pages[0].blocks).map(textOf)).toEqual(["Antes del gráfico."]);
  });

  it("keeps designed pages as a background with each text in a frame where it was", () => {
    const backdrop = { box: [0, 0, 595, 842] as Box, data: new Uint8Array([1]), type: "png" as const, figure: false };
    const poster = page(
      [
        line(span("GRAN VENTA", 197.5, 200, { size: 40, bold: true, right: 397.5, color: 0xffffff })),
        line(span("Todo con", 100, 400, { size: 20, right: 200 })),
        line(span("descuento", 100, 425, { size: 20, right: 210 })),
      ],
      { pictures: [backdrop], designed: true },
    );
    const doc = buildWordDocument(source(poster));
    const [background, ...rest] = doc.pages[0].blocks;
    expect(background).toMatchObject({ kind: "picture", width: 595, height: 842, anchor: { x: 0, y: 0, behind: true } });
    const [title, body] = paragraphs(rest);
    expect([title, body].map(textOf)).toEqual(["GRAN VENTA", "Todo con\ndescuento"]);
    expect(title.align).toBe("center");
    expect(title.heading).toBeUndefined();
    expect(title.frame!.x + title.frame!.width / 2).toBeCloseTo(297.5, 1);
    expect(body.frame).toMatchObject({ x: 100 });
    expect(body.frame!.y).toBeCloseTo(379.8, 0);
    expect(body.frame!.width).toBeGreaterThan(110);
    const word = readDocx(writeDocx(doc));
    const frames = word.sections[0].blocks.flatMap((block) => (block.kind === "paragraph" && block.frame ? [block.frame] : []));
    expect(frames).toHaveLength(2);
    expect(frames[1]).toMatchObject({ x: { from: "page", offset: 100 }, y: { from: "page" } });
  });

  it("keeps a page that could not be read as a full-page image", () => {
    const drawn = page([line(span("código", 72, 100, { mono: true }))], { needsOcr: true });
    const scan = { data: new Uint8Array([1, 2, 3]), type: "png" as const };
    const doc = buildWordDocument(source(drawn), new Map(), new Map([[0, scan]]));

    expect(doc.pages[0].blocks).toEqual([{ kind: "picture", data: scan.data, type: "png", width: 595, height: 842, anchor: { x: 0, y: 0, behind: true } }]);
  });
});

describe("readsAsText", () => {
  it("keeps a page as an image when the OCR finds only a few words on it", () => {
    expect(readsAsText([{ text: "NUEVO" }, { text: "MODELO 2027" }])).toBe(false);
    expect(readsAsText([{ text: "CONTRATO DE PRESTACIÓN DE SERVICIOS" }, { text: "Conste por el presente documento el contrato" }])).toBe(true);
  });
});
