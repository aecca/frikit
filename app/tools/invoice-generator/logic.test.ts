import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import {
  addDays,
  blankParty,
  buildInvoicePdf,
  documentLocale,
  documentText,
  draftStarted,
  emptySettings,
  endDateOf,
  formatDate,
  freshDraft,
  type InvoiceInput,
  invoiceView,
  nextNumber,
  readDraft,
  readSettings,
  standardTax,
  startingCurrency,
  startingPaper,
  totalsOf,
} from "./logic";

const viewLabels = {
  kinds: { quote: "Cotización", receipt: "Recibo", invoice: "Factura" },
  issueDate: "Fecha",
  validUntil: "Válida hasta",
  dueDate: "Vencimiento",
  tax: "Impuesto",
  reference: "Referencia",
  stamps: { none: "Sin sello", paid: "Pagado", pending: "Pendiente", void: "Anulado" },
};

const pdfLabels = {
  client: "Cliente",
  description: "Descripción",
  qty: "Cant.",
  unitPrice: "Precio",
  amount: "Importe",
  subtotal: "Subtotal",
  total: "Total",
  notes: "Notas",
};

const input: InvoiceInput = {
  kind: "invoice",
  number: "FAC-0007",
  issueDate: "2026-12-07",
  endDate: "2026-12-22",
  currency: "EUR",
  tax: { name: "IVA", rate: 21 },
  issuer: { name: "Taller Núñez", taxId: "NIF B12345678", contact: "Calle Mayor 3, Madrid\nhola@tallernunez.es" },
  client: { name: "Óptica Peña", taxId: "", contact: "" },
  lines: [
    { description: "Diseño de logotipo → 3 propuestas ✓", quantity: 1, unitPrice: 1250.5 },
    { description: "", quantity: 1, unitPrice: 0 },
    { description: "Horas de ajuste", quantity: 1.5, unitPrice: 40 },
  ],
  notes: "Transferencia a la cuenta ES12 3456 7890.",
  reference: "",
  stamp: "none",
};

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await task.promise;
  const texts: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const content = await (await pdf.getPage(number)).getTextContent();
    for (const item of content.items) if ("str" in item && item.str.trim()) texts.push(item.str);
  }
  const info = await pdf.getMetadata();
  await task.destroy();
  return { pages: pdf.numPages, text: texts.join("\n").replace(/\u00a0/g, " "), info: info.info as Record<string, unknown> };
}

describe("readSettings", () => {
  it("keeps what was saved and drops anything malformed", () => {
    expect(readSettings(null)).toEqual(emptySettings);
    expect(readSettings({ kind: "bill", currency: "XYZ", accent: "red", issuer: "x", taxes: { PEN: { name: 1 } }, last: { quote: 5 } })).toEqual(emptySettings);
    const saved = readSettings({
      kind: "invoice",
      currency: "EUR",
      accent: "#0f766e",
      issuer: { name: "Taller Núñez", taxId: "B123", contact: "Madrid", extra: true },
      taxes: { EUR: { name: "IVA", rate: "21" } },
      notes: { invoice: "Pago a 30 días" },
      last: { invoice: "FAC-0007" },
      paper: "letter",
    });
    expect(saved).toEqual({
      kind: "invoice",
      currency: "EUR",
      accent: "#0f766e",
      issuer: { name: "Taller Núñez", taxId: "B123", contact: "Madrid" },
      taxes: { EUR: { name: "IVA", rate: "21" } },
      notes: { invoice: "Pago a 30 días" },
      last: { invoice: "FAC-0007" },
      paper: "letter",
    });
    expect(readSettings({ paper: "a5" }).paper).toBeNull();
  });
});

describe("readDraft", () => {
  it("keeps the document in progress and repairs what does not fit", () => {
    const draft = readDraft({
      number: "FAC-0009",
      issueDate: "2026-12-01",
      term: 30,
      endDate: "mañana",
      reference: "OC-118",
      stamp: "paid",
      client: { name: "Óptica Peña", taxId: 7, contact: "" },
      lines: [{ id: "a", description: "Logo", quantity: "2", unitPrice: "150" }, { id: "a", description: "Copia" }, "x"],
    });
    expect(draft).toEqual({
      number: "FAC-0009",
      issueDate: "2026-12-01",
      term: 30,
      endDate: "",
      reference: "OC-118",
      stamp: "paid",
      client: { name: "Óptica Peña", taxId: "", contact: "" },
      lines: [
        { id: "a", description: "Logo", quantity: "2", unitPrice: "150" },
        { id: "line-1", description: "Copia", quantity: "1", unitPrice: "" },
        { id: "line-2", description: "", quantity: "1", unitPrice: "" },
      ],
    });
    expect(readDraft({ term: 31, stamp: "lost", lines: [] })).toEqual(freshDraft());
    expect(readDraft(null)).toEqual(freshDraft());
  });

  it("knows when a document was started", () => {
    expect(draftStarted(freshDraft())).toBe(false);
    expect(draftStarted({ ...freshDraft(), reference: "OC-1" })).toBe(true);
    expect(draftStarted({ ...freshDraft(), lines: [{ id: "a", description: "", quantity: "1", unitPrice: "20" }] })).toBe(true);
  });
});

describe("dates and paper", () => {
  it("counts the term from the issue date or keeps the date picked", () => {
    expect(endDateOf("none", "2026-12-10", "2026-12-31")).toBe("");
    expect(endDateOf(30, "2026-12-10", "")).toBe("2027-01-09");
    expect(endDateOf(15, "2028-02-20", "")).toBe("2028-03-06");
    expect(endDateOf("date", "2026-12-10", "2026-12-31")).toBe("2026-12-31");
    expect(addDays("", 7)).toBe("");
  });

  it("starts on Letter where that is the usual paper", () => {
    expect(startingPaper("es-MX")).toBe("letter");
    expect(startingPaper("en-US")).toBe("letter");
    expect(startingPaper("es-PE")).toBe("a4");
    expect(startingPaper("pt-BR")).toBe("a4");
    expect(startingPaper("es")).toBe("a4");
  });
});

describe("currency, tax and locale", () => {
  it("starts with the currency of the browser's country, else one per language", () => {
    expect(startingCurrency("es", "es-MX")).toBe("MXN");
    expect(startingCurrency("es", "es-EC")).toBe("USD");
    expect(startingCurrency("es", "es-419")).toBe("PEN");
    expect(startingCurrency("pt", "pt-PT")).toBe("EUR");
    expect(startingCurrency("en", "en-GB")).toBe("USD");
  });

  it("suggests the tax of the country the currency points to", () => {
    expect(standardTax("PEN", "es-419")).toEqual({ name: "IGV", rate: "18" });
    expect(standardTax("COP", "en-US")).toEqual({ name: "IVA", rate: "19" });
    expect(standardTax("USD", "es-EC")).toEqual({ name: "IVA", rate: "15" });
    expect(standardTax("EUR", "pt-PT")).toEqual({ name: "IVA", rate: "23" });
    expect(standardTax("EUR", "es-419")).toEqual({ name: "", rate: "" });
    expect(standardTax("USD", "en-US")).toEqual({ name: "", rate: "" });
    expect(standardTax("BRL", "pt-BR")).toEqual({ name: "", rate: "" });
  });

  it("writes amounts the way the currency's country does in the page language", () => {
    const money = (currency: Parameters<typeof documentLocale>[0], lang: Parameters<typeof documentLocale>[1], locale: string) =>
      new Intl.NumberFormat(documentLocale(currency, lang, locale), { style: "currency", currency }).format(1234.5);
    expect(money("PEN", "es", "es-419")).toBe("S/ 1,234.50");
    expect(money("EUR", "es", "es-ES")).toBe("1234,50 €");
    expect(money("EUR", "es", "es-419")).toBe("EUR 1,234.50");
    expect(money("BRL", "pt", "pt-PT")).toBe("R$ 1.234,50");
    expect(money("USD", "en", "en-US")).toBe("$1,234.50");
    expect(money("PEN", "en", "en-US")).toBe("PEN 1,234.50");
    expect(money("ARS", "es", "es")).toBe("$ 1.234,50");
  });
});

describe("nextNumber", () => {
  it("adds one to the last number and keeps its shape", () => {
    expect(nextNumber(undefined, "FAC")).toBe("FAC-0001");
    expect(nextNumber("FAC-0007", "FAC")).toBe("FAC-0008");
    expect(nextNumber("F001-00000123", "FAC")).toBe("F001-00000124");
    expect(nextNumber("2026-099", "COT")).toBe("2026-100");
    expect(nextNumber("999", "COT")).toBe("1000");
    expect(nextNumber("COT-001-B", "COT")).toBe("COT-002-B");
    expect(nextNumber("Sin número", "COT")).toBe("COT-0001");
  });
});

describe("formatDate", () => {
  it("writes the date in the page language without shifting the day", () => {
    expect(formatDate("2026-12-07", "es-PE")).toBe("7 de diciembre de 2026");
    expect(formatDate("2026-12-07", "pt-BR")).toBe("7 de dezembro de 2026");
    expect(formatDate("2026-12-07", "en-US")).toBe("December 7, 2026");
    expect(formatDate("", "es-PE")).toBe("");
  });
});

describe("totalsOf", () => {
  it("rounds each line to the currency's digits so the sums add up", () => {
    expect(totalsOf([{ description: "a", quantity: 1, unitPrice: 1.005 }], 0, 2).total).toBe(1.01);
    expect(totalsOf([{ description: "a", quantity: 3, unitPrice: 33.333 }], 18, 2)).toEqual({ amounts: [100], subtotal: 100, tax: 18, total: 118 });
    expect(totalsOf([{ description: "a", quantity: 1, unitPrice: 1234.5 }], 19, 0)).toEqual({ amounts: [1235], subtotal: 1235, tax: 235, total: 1470 });
    expect(totalsOf([{ description: "a", quantity: 2, unitPrice: 100 }, { description: "Descuento", quantity: 1, unitPrice: -50 }], 0, 2).total).toBe(150);
  });
});

describe("invoiceView", () => {
  it("formats every figure and date for the document's locale", () => {
    const view = invoiceView(input, viewLabels, "es-ES");
    expect(view.title).toBe("Factura");
    expect(view.details).toEqual([
      { label: "Fecha", value: "7 de diciembre de 2026" },
      { label: "Vencimiento", value: "22 de diciembre de 2026" },
    ]);
    expect(view.rows).toEqual([
      { description: "Diseño de logotipo → 3 propuestas ✓", quantity: "1", unitPrice: "1250,50 €", amount: "1250,50 €" },
      { description: "Horas de ajuste", quantity: "1,5", unitPrice: "40,00 €", amount: "60,00 €" },
    ]);
    expect(view.subtotal).toBe("1310,50 €");
    expect(view.tax).toEqual({ label: "IVA (21 %)", amount: "275,21 €" });
    expect(view.total).toBe("1585,71 €");
  });

  it("names the second date by document type and leaves out what is empty", () => {
    const quote = invoiceView({ ...input, kind: "quote", tax: { name: "", rate: 7.5 } }, viewLabels, "es-PE");
    expect(quote.details.map((detail) => detail.label)).toEqual(["Fecha", "Válida hasta"]);
    expect(quote.tax?.label).toBe("Impuesto (7.5%)");
    const receipt = invoiceView({ ...input, kind: "receipt", client: blankParty, tax: { name: "IVA", rate: 0 }, notes: "  " }, viewLabels, "es-PE");
    expect(receipt.details.map((detail) => detail.label)).toEqual(["Fecha"]);
    expect(receipt.client).toBeNull();
    expect(receipt.tax).toBeNull();
    expect(receipt.notes).toBe("");
    expect(invoiceView({ ...input, tax: { name: "IVA", rate: 140 } }, viewLabels, "es-ES").tax).toBeNull();
  });

  it("adds the reference and the stamp, never a stamp on a quote", () => {
    const view = invoiceView({ ...input, reference: " OC-118 ", stamp: "paid" }, viewLabels, "es-ES");
    expect(view.details.at(-1)).toEqual({ label: "Referencia", value: "OC-118" });
    expect(view.stamp).toEqual({ label: "Pagado", tone: "paid" });
    expect(documentText(view)).toContain("OC-118");
    expect(invoiceView({ ...input, kind: "quote", stamp: "paid" }, viewLabels, "es-ES").stamp).toBeNull();
    expect(invoiceView({ ...input, stamp: "none" }, viewLabels, "es-ES").stamp).toBeNull();
  });

  it("collects the text a person typed", () => {
    const text = documentText(invoiceView(input, viewLabels, "es-ES"));
    expect(text).toContain("Diseño de logotipo → 3 propuestas ✓");
    expect(text).toContain("hola@tallernunez.es");
    expect(text).not.toContain("Factura");
  });
});

describe("buildInvoicePdf", () => {
  it("writes the euro sign, the dates and the tax as shown on screen", async () => {
    const view = invoiceView(input, viewLabels, "es-ES");
    const pdf = await readPdf(await buildInvoicePdf(view, pdfLabels, { accent: "#1d4ed8", logo: null, locale: "es-ES", paper: "a4" }));
    expect(pdf.pages).toBe(1);
    expect(pdf.info.Title).toBe("Factura FAC-0007");
    expect(pdf.info.Language).toBe("es-ES");
    for (const piece of ["FACTURA", "FAC-0007", "Taller Núñez", "Calle Mayor 3, Madrid", "CLIENTE", "Óptica Peña", "7 de diciembre de 2026", "22 de diciembre de 2026", "1250,50 €", "IVA (21 %)", "275,21 €", "1585,71 €", "Transferencia a la cuenta ES12 3456 7890."]) {
      expect(pdf.text).toContain(piece);
    }
    expect(pdf.text).toContain("Diseño de logotipo ? 3 propuestas ?");
  });

  it("adds pages for long documents and keeps the logo", async () => {
    const logo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const lines = Array.from({ length: 60 }, (_, index) => ({ description: `Servicio ${index + 1}`, quantity: 1, unitPrice: 10 }));
    const view = invoiceView({ ...input, currency: "PEN", lines }, viewLabels, "es-PE");
    const bytes = await buildInvoicePdf(view, pdfLabels, { accent: "#000000", logo, locale: "es-PE", paper: "a4" });
    const pdf = await readPdf(bytes);
    expect(pdf.pages).toBe(3);
    expect(pdf.text.match(/Descripción/g)?.length).toBe(3);
    expect(pdf.text).toContain("Servicio 60");
    expect(pdf.text).toContain("S/ 600.00");
    expect(new TextDecoder("latin1").decode(bytes)).toContain("/Subtype /Image");
  });

  it("uses the paper picked and prints the stamp and the reference", async () => {
    const view = invoiceView({ ...input, reference: "OC-118", stamp: "void" }, viewLabels, "es-ES");
    const bytes = await buildInvoicePdf(view, pdfLabels, { accent: "#1d4ed8", logo: null, locale: "es-ES", paper: "letter" });
    const document = await PDFDocument.load(bytes);
    expect(document.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    const pdf = await readPdf(bytes);
    expect(pdf.text).toContain("ANULADO");
    expect(pdf.text).toContain("Referencia");
    expect(pdf.text).toContain("OC-118");
  });
});
