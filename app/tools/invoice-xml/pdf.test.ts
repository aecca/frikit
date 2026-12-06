import { readdirSync, readFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { vocabulary } from "./labels";
import { readInvoiceFile } from "./logic";
import type { Invoice } from "./model";
import { invoicePdf, printableText } from "./pdf";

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

async function winAnsi() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  return new Set(font.getCharacterSet());
}

describe("printableText", () => {
  it("keeps what Helvetica can print and swaps or simplifies the rest", async () => {
    const charset = await winAnsi();
    expect(printableText("AV. EJÉRCITO, MUÑOZ, PINGÜINO € “Ñandú” – —", charset)).toBe("AV. EJÉRCITO, MUÑOZ, PINGÜINO € “Ñandú” – —");
    expect(printableText("−5 % x​y﻿", charset)).toBe("-5 % xy");
    expect(printableText("Łódź, Brașov, Hà Nội", charset)).toBe("?ódz, Brasov, Hà Noi");
    expect(printableText("Cáceres", charset)).toBe("Cáceres");
    expect(printableText("Café 😀 東京", charset)).toBe("Café ? ??");
    expect(printableText("uno\tdos\r\ntres", charset)).toBe("uno dos \ntres");
  });
});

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
