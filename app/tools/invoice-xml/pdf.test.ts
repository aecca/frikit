import { readdirSync, readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { formatDate, vocabulary } from "./labels";
import { readInvoiceFile } from "./logic";
import type { Invoice, Receipt } from "./model";
import { batchPdf, invoicePdf, type ReportTexts } from "./pdf";

const folder = new URL("./samples/", import.meta.url);
const pageWidth = 595.28;
const pageHeight = 841.89;

function invoiceOf(name: string): Invoice {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder))));
  if (entry.result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return entry.result.invoice;
}

type Piece = { text: string; left: number; right: number; y: number };

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await task.promise;
  const pages: { text: string; pieces: Piece[]; width: number; height: number }[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const pieces: Piece[] = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const [, , , , x, y]: number[] = item.transform;
      pieces.push({ text: item.str.replace(/ /g, " "), left: x, right: x + item.width, y });
    }
    const text = pieces
      .map((piece) => piece.text)
      .join(" ")
      .replace(/\s+/g, " ");
    pages.push({ text, pieces, width: viewport.width, height: viewport.height });
  }
  await task.destroy();
  return pages;
}

describe("invoicePdf", () => {
  const samples = readdirSync(folder)
    .filter((name) => name.endsWith(".xml"))
    .filter((name) => readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder))))[0].result.kind === "invoice");

  it.each(samples)("makes a readable A4 copy of %s", async (name) => {
    const invoice = invoiceOf(name);
    const bytes = await invoicePdf(invoice, "es", "es-419");
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(document.getTitle()).toContain(invoice.number ?? "");
    const pages = await readPdf(bytes);
    const all = pages.map((page) => page.text).join(" ");
    expect(all).toContain(invoice.number ?? "");
    if (invoice.seller.name) expect(all).toContain(invoice.seller.name);
    pages.forEach((page, index) => {
      expect(page.width).toBeCloseTo(pageWidth, 1);
      expect(page.height).toBeCloseTo(pageHeight, 1);
      expect(page.text).toContain("Copia legible generada a partir del XML.");
      expect(page.text).toContain(`Página ${index + 1} de ${pages.length}`);
      for (const piece of page.pieces) {
        expect(piece.left).toBeGreaterThanOrEqual(47.5);
        expect(piece.right).toBeLessThanOrEqual(pageWidth - 47.5);
      }
    });
  });

  it("shows the totals, the payment terms and the identifiers", async () => {
    const [page] = await readPdf(await invoicePdf(invoiceOf("pe-factura.xml"), "es", "es-PE"));
    for (const text of ["Factura F001-00000482", "Perú · SUNAT", "Monto gravado", "IGV 18 %", "S/ 2,737.60", "Cuota 2", "Detracción", "OC-2026-0157"]) {
      expect(page.text).toContain(text);
    }
    const [colombia] = await readPdf(await invoicePdf(invoiceOf("co-contenedor.xml"), "es", "es-CO"));
    for (const text of ["Validada por la DIAN el 19 de noviembre de 2026", "Retención IVA 15 %", "$ 48.078,75", "CUFE"]) {
      expect(colombia.text).toContain(text);
    }
    const [payment] = await readPdf(await invoicePdf(invoiceOf("mx-pago-40.xml"), "es", "es-MX"));
    for (const text of ["Pagos recibidos", "A-1590", "A-1602", "Total pagado", "$8,120.00", "7F49C1E8-3C6D-4373-83A2-602C3D68680A"]) {
      expect(payment.text).toContain(text);
    }
  });

  it("shows what SEFAZ, the SII and the SRI put in their documents", async () => {
    const brazil = { text: (await readPdf(await invoicePdf(invoiceOf("br-nfe-proc.xml"), "pt", "pt-BR"))).map((page) => page.text).join(" ") };
    for (const text of [
      "NF-e 4821",
      "Brasil · SEFAZ",
      "Autorizada pela SEFAZ em 18 de novembro de 2026",
      "Natureza da operação",
      "Saída",
      "Inscrição estadual",
      "ICMS 12 % incluso",
      "R$ 6.125,50",
      "Chave de acesso",
      "35261141827365000171550010000048211730159485",
      "Protocolo de autorização",
    ]) {
      expect(brazil.text).toContain(text);
    }
    const [chile] = await readPdf(await invoicePdf(invoiceOf("cl-nota-credito.xml"), "es", "es-CL"));
    for (const text of ["Nota de Crédito Electrónica 164", "Chile · SII", "Giro", "ÑUÑOA", "Corrige montos (3)", "Factura Electrónica 1043", "$8.050"]) {
      expect(chile.text).toContain(text);
    }
    const [ecuador] = await readPdf(await invoicePdf(invoiceOf("ec-autorizacion-factura.xml"), "es", "es-EC"));
    for (const text of [
      "Factura 001-002-000007315",
      "Ecuador · SRI",
      "Autorizada por el SRI el 18 de noviembre de 2026",
      "Monto gravado 15 %",
      "Monto gravado 0 %",
      "$1.402,00",
      "Clave de acceso",
      "1811202601099187364300120010020000073154821037510",
    ]) {
      expect(ecuador.text).toContain(text);
    }
  });

  it("writes the currency code when Helvetica has no symbol for it", async () => {
    const invoice = { ...invoiceOf("mx-ingreso-40.xml"), currency: "KRW" };
    const [page] = await readPdf(await invoicePdf(invoice, "en", "en-US"));
    expect(page.text).toContain("KRW 13,775");
    expect(page.text).not.toContain("₩");
  });

  it("splits long invoices across pages and keeps every item", async () => {
    const base = invoiceOf("pe-factura.xml");
    const lines = Array.from({ length: 180 }, (_, index) => ({
      ...base.lines[index % base.lines.length],
      code: `ITEM-${String(index + 1).padStart(4, "0")}`,
      description:
        index % 25 === 0
          ? `REPUESTO CON DESCRIPCIÓN MUY LARGA ${"PARA PROBAR EL AJUSTE DE LÍNEA ".repeat(12)}Y UNA REFERENCIA SIN ESPACIOS ${"X".repeat(160)} FIN-${index + 1}`
          : `REPUESTO NÚMERO ${index + 1}`,
    }));
    const invoice = { ...base, lines, notes: [...base.notes, "NOTA ".repeat(400)] };
    const pages = await readPdf(await invoicePdf(invoice, "es", "es-PE"));
    expect(pages.length).toBeGreaterThan(3);
    const all = pages.map((page) => page.text).join(" ");
    for (let index = 1; index <= 180; index += 1) expect(all).toContain(`ITEM-${String(index).padStart(4, "0")}`);
    pages.forEach((page, index) => {
      expect(page.text).toContain(`Página ${index + 1} de ${pages.length}`);
      for (const piece of page.pieces) {
        expect(piece.left).toBeGreaterThanOrEqual(47.5);
        expect(piece.right).toBeLessThanOrEqual(pageWidth - 47.5);
        expect(piece.y).toBeGreaterThanOrEqual(29);
        expect(piece.y).toBeLessThanOrEqual(pageHeight - 47.5);
        if (piece.y < 60) expect(["Copia legible generada a partir del XML.", `Página ${index + 1} de ${pages.length}`]).toContain(piece.text);
      }
    });
    expect(pages.filter((page) => page.text.includes("Descripción")).length).toBe(pages.filter((page) => page.text.includes("ITEM-")).length);
    const pageOf = (text: string) => pages.findIndex((page) => page.pieces.some((piece) => piece.text === text));
    for (let index = 0; index < 180; index += 1) {
      const code = `ITEM-${String(index + 1).padStart(4, "0")}`;
      const last = index % 25 === 0 ? `FIN-${index + 1}` : `REPUESTO NÚMERO ${index + 1}`;
      const end = pages.findIndex((page) => page.pieces.some((piece) => piece.text === last || piece.text.endsWith(` ${last}`)));
      expect(end, code).toBe(pageOf(code));
    }
  });

  it("splits an item only when it is taller than a page", async () => {
    const base = invoiceOf("pe-factura.xml");
    const giant = { ...base.lines[0], code: "GIGANTE", description: Array.from({ length: 70 }, (_, index) => `Línea ${index + 1}`).join("\n") };
    const pages = await readPdf(await invoicePdf({ ...base, lines: [base.lines[0], giant, base.lines[1]] }, "es", "es-PE"));
    const first = pages.findIndex((page) => page.text.includes("Línea 1 "));
    const last = pages.findIndex((page) => page.text.includes("Línea 70"));
    expect(last).toBeGreaterThan(first);
    expect(pages[first].text).toContain("SRV-MP-01");
  });

  it("speaks the reader's language", async () => {
    for (const lang of ["pt", "en"] as const) {
      const [page] = await readPdf(await invoicePdf(invoiceOf("co-factura.xml"), lang, lang === "pt" ? "pt-BR" : "en-US"));
      expect(page.text).toContain(vocabulary[lang].footer);
      expect(page.text).toContain(vocabulary[lang].sections.totals);
    }
  });
});

describe("batchPdf", () => {
  const texts: ReportTexts = {
    overview: "Resumen del lote",
    date: "Fecha",
    party: "Cliente o emisor",
    taxId: "Documento",
    reportFooter: "Resumen generado a partir de los XML.",
    outcome: (status) => ({ accepted: "Aceptada", observed: "Con observaciones", rejected: "Rechazada", other: "Sin respuesta clara" })[status],
    noAnswer: () => "Sin constancia",
  };
  const factura = invoiceOf("pe-factura.xml");
  const [cdrEntry] = readInvoiceFile("pe-cdr.xml", new Uint8Array(readFileSync(new URL("pe-cdr.xml", folder))));
  const cdr = (cdrEntry.result as { kind: "receipt"; receipt: Receipt }).receipt;

  it("lists each document under its type with its whole date and what SUNAT answered", async () => {
    const boleta = invoiceOf("pe-boleta.xml");
    const credit = invoiceOf("pe-nota-credito.xml");
    const bytes = await batchPdf([{ invoice: factura, receipt: cdr }, { invoice: boleta }, { invoice: credit }], undefined, "es", "es-PE", {
      title: "3 comprobantes",
      period: "noviembre de 2026",
      texts,
    });
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    expect((await PDFDocument.load(bytes, { updateMetadata: false })).getTitle()).toBe("3 comprobantes");
    const pages = await readPdf(bytes);
    expect(pages).toHaveLength(1);
    const [page] = pages;
    for (const text of ["3 comprobantes", "noviembre de 2026", "Resumen del lote", factura.number, boleta.number, credit.number, "Aceptada", "Sin constancia", "Página 1 de 1"]) {
      expect(page.text).toContain(text);
    }
    for (const invoice of [boleta, credit]) expect(page.text).toContain(formatDate(invoice.issued ?? "", "es-PE", "medium"));
  });

  it("lists Brazilian, Chilean and Ecuadorian documents", async () => {
    const chilean = readInvoiceFile("cl-envio-dte.xml", new Uint8Array(readFileSync(new URL("cl-envio-dte.xml", folder)))).flatMap(({ result }) =>
      result.kind === "invoice" ? [result.invoice] : [],
    );
    const invoices = [invoiceOf("br-nfe-proc.xml"), ...chilean, invoiceOf("ec-autorizacion-factura.xml"), invoiceOf("br-nfce.xml")];
    const pages = await readPdf(await batchPdf(invoices.map((invoice) => ({ invoice })), undefined, "es", "es-CL", { title: "5 comprobantes", texts }));
    expect(pages).toHaveLength(1);
    const [page] = pages;
    for (const text of ["4821", "1043", "287", "001-002-000007315", "15204", "41.827.365/0001-71", "0991873643001", "76482915-8", "53.719.284/0001-37"]) {
      expect(page.pieces.map((piece) => piece.text)).toContain(text);
    }
    expect(page.text).toContain("Factura No Afecta o Exenta Electrónica · 1");
    expect(page.text).not.toContain("Sin constancia");
    for (const piece of page.pieces) expect(piece.right).toBeLessThanOrEqual(pageWidth - 47.5);
  });

  it("repeats the column names on every page of a long month", async () => {
    const month = Array.from({ length: 90 }, (_, index) => ({ invoice: { ...factura, number: `F001-${String(index + 1).padStart(8, "0")}` } }));
    const pages = await readPdf(await batchPdf(month, undefined, "es", "es-PE", { title: "90 comprobantes", texts }));
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((page, index) => {
      expect(page.text).toContain("Cliente o emisor");
      expect(page.text).toContain(`Página ${index + 1} de ${pages.length}`);
    });
    expect(pages.map((page) => page.text).join(" ")).toContain("F001-00000090");
  });
});
