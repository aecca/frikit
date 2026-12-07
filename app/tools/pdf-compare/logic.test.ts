import { PDFDocument, type PDFPage, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { readPage, type SourcePage } from "./extract";
import { compareDocuments } from "./logic";

const intro =
  "Conste por el presente documento el contrato de mantenimiento que celebran CLIMA ANDINO S.A.C. y el CLIENTE, en los términos siguientes:";

const clauses = [
  "El presente contrato tiene por objeto la prestación del servicio de mantenimiento preventivo y correctivo de los equipos de climatización instalados en la sede principal del CLIENTE.",
  "El PROVEEDOR informará por escrito cualquier incidencia que pueda afectar su ejecución.",
  "El pago se realizará dentro de los treinta (30) días calendario siguientes a la recepción de la factura y del informe técnico del mes.",
  "El monto total del contrato asciende a S/ 12,500.00 incluido IGV y se pagará en doce cuotas iguales.",
  "El PROVEEDOR garantiza los repuestos instalados por un periodo de seis meses y se compromete a reemplazar, sin costo, cualquier pieza que presente defectos de fabricación.",
  "Las partes guardarán reserva sobre la información técnica y comercial a la que tengan acceso con motivo del contrato, incluso después de su terminación.",
  "Por cada día de retraso injustificado en la atención de una emergencia se aplicará una penalidad equivalente al uno por ciento del pago mensual.",
  "Cualquiera de las partes podrá resolver el contrato ante el incumplimiento grave de la otra, previa comunicación notarial con un plazo de quince días.",
  "El PROVEEDOR mantendrá vigente una póliza de responsabilidad civil por un monto no menor de S/ 200,000.00 durante toda la vigencia del contrato.",
  "El personal asignado por el PROVEEDOR no tendrá vínculo laboral con el CLIENTE y deberá cumplir las normas de seguridad vigentes en la sede.",
];

const base = [intro, ...clauses];

type Shape = { margin?: number; size?: number; header?: string; footer?: boolean };

async function makePdf(paragraphs: string[], { margin = 72, size = 11, header, footer = false }: Shape = {}) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const [width, height] = [595, 842];
  const leading = size * 1.4;
  const pages: PDFPage[] = [];
  let page = document.addPage([width, height]);
  pages.push(page);
  let y = height - margin;
  for (const paragraph of paragraphs) {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(longer, size) > width - margin * 2) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    if (line) lines.push(line);
    for (const text of lines) {
      if (y - leading < margin) {
        page = document.addPage([width, height]);
        pages.push(page);
        y = height - margin;
      }
      page.drawText(text, { x: margin, y: y - size, size, font });
      y -= leading;
    }
    y -= leading * 0.6;
  }
  pages.forEach((each, index) => {
    if (header) each.drawText(header, { x: margin, y: height - margin / 2, size: 8, font });
    if (footer) each.drawText(`Página ${index + 1} de ${pages.length}`, { x: width / 2 - 30, y: margin / 2, size: 8, font });
  });
  return document.save();
}

async function blankPdf() {
  const document = await PDFDocument.create();
  document.addPage([595, 842]).drawRectangle({ x: 72, y: 400, width: 300, height: 200 });
  return document.save();
}

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, verbosity: 0 });
  const document = await task.promise;
  const pages: SourcePage[] = [];
  for (let index = 0; index < document.numPages; index++) pages.push(await readPage(document, index));
  await task.destroy();
  return pages;
}

async function compare(left: string[], right: string[], leftShape?: Shape, rightShape?: Shape) {
  return compareDocuments(await readPdf(await makePdf(left, leftShape)), await readPdf(await makePdf(right, rightShape)));
}

function summary(changes: { kind: string; removed: string; added: string; furniture: boolean }[]) {
  return changes.map(({ kind, removed, added, furniture }) => ({ kind, removed, added, furniture }));
}

describe("compareDocuments", () => {
  it("finds exactly the three edits between two versions of a contract", async () => {
    const revised = [...base];
    revised[2] = `${clauses[1]} Adicionalmente, el PROVEEDOR designará un coordinador responsable.`;
    revised[3] = clauses[2].replace("treinta (30)", "quince (15)");
    revised[4] = clauses[3].replace("12,500.00", "12,800.00");
    const result = await compare(base, revised);
    expect(summary(result.changes)).toEqual([
      { kind: "insert", removed: "", added: "Adicionalmente, el PROVEEDOR designará un coordinador responsable.", furniture: false },
      { kind: "replace", removed: "treinta (30)", added: "quince (15)", furniture: false },
      { kind: "replace", removed: "12,500.00", added: "12,800.00", furniture: false },
    ]);
    expect(result.changes.map((change) => [change.removedWords, change.addedWords])).toEqual([
      [0, 7],
      [2, 2],
      [1, 1],
    ]);
    expect(result.rough).toBe(false);
  });

  it("places each change on both pages", async () => {
    const revised = [...base];
    revised[4] = clauses[3].replace("12,500.00", "12,800.00");
    revised.splice(6, 1);
    const [amount, removal] = (await compare(base, revised)).changes;
    for (const box of [...amount.left, ...amount.right]) {
      expect(box.page).toBe(0);
      expect(box.w).toBeGreaterThan(0.02);
      expect(box.x).toBeGreaterThan(0);
      expect(box.x + box.w).toBeLessThan(1);
    }
    expect(amount.left[0].y).toBeCloseTo(amount.right[0].y, 2);
    expect(removal.kind).toBe("delete");
    expect(removal.left.length).toBeGreaterThan(1);
    expect(removal.right).toHaveLength(1);
    expect(removal.right[0].w).toBe(0);
  });

  it("reports nothing when only the margins and line breaks change", async () => {
    const result = await compare(base, base, {}, { margin: 110, size: 10 });
    expect(result.changes).toEqual([]);
    expect(result.left.words).toBe(result.right.words);
  });

  it("ignores repeated headers, footers and page numbers but reports a changed header once", async () => {
    const long = [...base, ...base, ...base];
    const header = "CLIMA ANDINO S.A.C. · Borrador para revisión";
    const same = await compare(long, long, { header, footer: true }, { header, footer: true, margin: 90 });
    expect(same.changes).toEqual([]);
    expect(same.left.repeated).toBe(true);
    expect(same.left.pages).toBeLessThan(same.right.pages);
    const final = await compare(long, long, { header, footer: true }, { header: "CLIMA ANDINO S.A.C. · Versión final", footer: true });
    expect(summary(final.changes)).toEqual([
      { kind: "replace", removed: "Borrador para revisión", added: "Versión final", furniture: true },
    ]);
  });

  it("shows a moved paragraph as one move", async () => {
    const moved = [...base];
    const [paragraph] = moved.splice(5, 1);
    moved.splice(9, 0, paragraph);
    const result = await compare(base, moved);
    expect(summary(result.changes)).toEqual([{ kind: "move", removed: paragraph, added: paragraph, furniture: false }]);
    expect(result.changes[0].left[0].y).toBeLessThan(result.changes[0].right[0].y);
  });

  it("says when a document has no text to compare", async () => {
    const result = compareDocuments(await readPdf(await blankPdf()), await readPdf(await makePdf(base)));
    expect(result.left.words).toBe(0);
    expect(result.left.textless).toEqual([0]);
    expect(result.right.textless).toEqual([]);
  });
});
