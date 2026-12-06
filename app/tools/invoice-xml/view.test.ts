import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Lang } from "~/lib/paths";
import {
  codeName,
  currencyName,
  excelDate,
  formatDate,
  formatMoment,
  isCurrencyCode,
  money,
  percent,
  quantity,
  unitName,
  vocabulary,
} from "./labels";
import { readInvoiceFile } from "./logic";
import type { Invoice } from "./model";
import { documentTitle, fileStem, invoiceSummary, invoiceView } from "./view";

const folder = new URL("./samples/", import.meta.url);

function invoiceOf(name: string): Invoice {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder))));
  if (entry.result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return entry.result.invoice;
}

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value).replace(/[  ]/g, " "));
}

describe("money", () => {
  it("uses the invoice currency and the reader's locale", () => {
    expect(plain(money(2737.6, "PEN", "es-PE"))).toBe("S/ 2,737.60");
    expect(plain(money(13775, "MXN", "es-MX"))).toBe("$13,775.00");
    expect(plain(money(2874025, "COP", "es-CO"))).toBe("$ 2.874.025");
    expect(plain(money(2737.6, "PEN", "pt-BR"))).toBe("PEN 2.737,60");
  });

  it("never hides decimals that are in the XML", () => {
    expect(plain(money(48078.75, "COP", "es-CO"))).toBe("$ 48.078,75");
    expect(plain(money(4.2373, "PEN", "es-PE"))).toBe("S/ 4.2373");
    expect(plain(money(0.0847, "PEN", "es-PE"))).toBe("S/ 0.0847");
    expect(plain(money(1.5, "PEN", "es-PE"))).toBe("S/ 1.50");
  });

  it("writes the currency code when the symbol cannot be printed", () => {
    expect(plain(money(1, "PEN", "es-PE", () => false))).toBe("PEN 1.00");
    expect(plain(money(1, "PEN", "es-PE", () => true))).toBe("S/ 1.00");
  });

  it("shows a plain number when there is no currency", () => {
    expect(money(1500, "XXX", "es-MX")).toBe("1,500");
    expect(money(1500, "", "es-MX")).toBe("1,500");
    expect(isCurrencyCode("PEN")).toBe(true);
    expect(isCurrencyCode("XXX")).toBe(false);
    expect(isCurrencyCode("pen")).toBe(false);
    expect(isCurrencyCode("SOLES")).toBe(false);
  });
});

describe("numbers, dates and codes", () => {
  it("formats quantities and rates", () => {
    expect(quantity(3.5, "es-CO")).toBe("3,5");
    expect(quantity(1234567.125, "es-MX")).toBe("1,234,567.125");
    expect(percent(2.5, "es-CO")).toBe("2,5 %");
    expect(percent(18, "es-PE")).toBe("18 %");
  });

  it("formats dates without shifting the day", () => {
    expect(formatDate("2026-12-03", "es-PE")).toBe("3 de diciembre de 2026");
    expect(formatDate("2026-12-03", "pt-BR")).toBe("3 de dezembro de 2026");
    expect(formatDate("2026-12-03", "en-US", "medium")).toBe("Dec 3, 2026");
    expect(formatDate("2026-02-30", "es-PE")).toBe("2026-02-30");
    expect(formatDate("30/11/2026", "es-PE")).toBe("30/11/2026");
    expect(plain(formatMoment("2026-11-19", "09:31:05", "es-CO"))).toBe("19 de noviembre de 2026, 9:31 a. m.");
    expect(formatMoment("2026-11-19", undefined, "es-CO")).toBe("19 de noviembre de 2026");
    expect(formatMoment(undefined, "09:31:05", "es-CO")).toBeUndefined();
  });

  it("turns dates into Excel serial numbers", () => {
    expect(excelDate("2026-11-18")).toBe(46344);
    expect(excelDate("1900-03-01")).toBe(61);
    expect(excelDate("2026-13-01")).toBeUndefined();
    expect(excelDate(undefined)).toBeUndefined();
  });

  it("names currencies, units and codes", () => {
    expect(currencyName("PEN", "es", "es-PE")).toBe("Sol peruano (PEN)");
    expect(currencyName("COP", "pt", "pt-BR")).toBe("Peso colombiano (COP)");
    expect(currencyName("MXN", "en", "en-US")).toBe("Mexican Peso (MXN)");
    expect(currencyName("XXX", "es", "es-MX")).toBe("No aplica (XXX)");
    expect(unitName({ code: "NIU" }, "es")).toBe("Unidad");
    expect(unitName({ code: "kgm" }, "pt")).toBe("Quilograma");
    expect(unitName({ code: "HUR" }, "en")).toBe("Hour");
    expect(unitName({ code: "H87", name: "Pieza" }, "en")).toBe("Pieza");
    expect(unitName({ code: "94" }, "es")).toBe("94");
    expect(unitName(undefined, "es")).toBeUndefined();
    expect(codeName({ code: "G03", name: "Gastos en general" })).toBe("Gastos en general (G03)");
    expect(codeName({ code: "601" })).toBe("601");
    expect(codeName(undefined)).toBeUndefined();
  });

  it("has every text in the three languages", () => {
    const shape = (value: unknown): unknown =>
      typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
        : typeof value;
    const languages: Lang[] = ["es", "pt", "en"];
    for (const lang of languages) {
      expect(shape(vocabulary[lang])).toEqual(shape(vocabulary.es));
      const strings = JSON.stringify(vocabulary[lang]).match(/"[^"]*"/g) ?? [];
      expect(strings).not.toContain('""');
    }
  });
});

describe("invoiceView", () => {
  it("lays out a Peruvian factura", () => {
    const view = plain(invoiceView(invoiceOf("pe-factura.xml"), "es", "es-PE"));
    expect(view.title).toBe("Factura F001-00000482");
    expect(view.origin).toBe("Perú · SUNAT");
    expect(view.status).toBeUndefined();
    expect(view.warning).toBeUndefined();
    expect(view.facts).toEqual([
      { label: "Fecha de emisión", value: "18 de noviembre de 2026, 10:42 a. m." },
      { label: "Vencimiento", value: "18 de diciembre de 2026" },
      { label: "Moneda", value: "Sol peruano (PEN)" },
    ]);
    expect(view.seller).toEqual({
      title: "Emisor",
      name: "COMERCIALIZADORA ANDINA DEL SUR S.A.C.",
      fields: [
        { label: "RUC", value: "20987654326" },
        { label: "Nombre comercial", value: "ANDINA DEL SUR" },
        { label: "Dirección", value: "AV. EJÉRCITO 1250 OF. 302, URB. LA ESTRELLA, AREQUIPA" },
      ],
    });
    expect(view.buyer.title).toBe("Cliente");
    expect(view.lines.map((line) => line.number)).toEqual([1, 2, 3]);
    expect(view.lines[1]).toEqual({
      number: 2,
      code: "BAT-48V",
      description: "BATERÍA DE TRACCIÓN 48 V PARA MONTACARGAS",
      quantity: "1",
      unit: "Unidad",
      unitPrice: "S/ 1,200.00",
      discount: "S/ 60.00",
      amount: "S/ 1,140.00",
      free: false,
    });
    expect(view.lines[0].unit).toBe("Servicio");
    expect(view.columns).toEqual({ code: true, unit: true, discount: true });
    expect(view.totals).toEqual([
      { label: "Monto gravado", value: "S/ 2,320.00", total: false, after: false },
      { label: "IGV 18 %", value: "S/ 417.60", total: false, after: false },
      { label: "Total", value: "S/ 2,737.60", total: true, after: false },
    ]);
    expect(view.terms).toEqual([
      { label: "Forma de pago", value: "Crédito" },
      { label: "Pendiente de pago", value: "S/ 2,408.60" },
      { label: "Cuota 1", value: "S/ 1,204.30", detail: "vence el 3 de diciembre de 2026" },
      { label: "Cuota 2", value: "S/ 1,204.30", detail: "vence el 18 de diciembre de 2026" },
      { label: "Detracción", value: "12 % · S/ 329.00" },
    ]);
    expect(view.references).toEqual([{ label: "Orden de compra", value: "OC-2026-0157" }]);
    expect(view.notes).toHaveLength(2);
    expect(view.ids).toEqual([]);
  });

  it("explains a credit note's reason and the invoice it changes", () => {
    const view = plain(invoiceView(invoiceOf("pe-nota-credito.xml"), "es", "es-PE"));
    expect(view.title).toBe("Nota de crédito FC01-00000031");
    expect(view.references).toEqual([
      { label: "Motivo", value: "Devolución por ítem (07)", detail: "DEVOLUCIÓN DE BATERÍA POR FALLA DE FÁBRICA" },
      { label: "Modifica a", value: "Factura F001-00000482" },
    ]);
  });

  it("shows free items, a global discount and the perception after the total", () => {
    const view = plain(invoiceView(invoiceOf("pe-factura-percepcion.xml"), "es", "es-PE"));
    expect(view.lines[1]).toMatchObject({ unitPrice: "S/ 15.00", amount: "S/ 15.00", free: true });
    expect(view.totals).toEqual([
      { label: "Descuento", value: "S/ 20.00", total: false, after: false },
      { label: "Monto gravado", value: "S/ 380.00", total: false, after: false },
      { label: "IGV 18 %", value: "S/ 68.40", total: false, after: false },
      { label: "Total", value: "S/ 448.40", total: true, after: false },
      { label: "Entregado gratis", value: "S/ 15.00", total: false, after: true },
      { label: "Percepción", value: "S/ 8.97", total: false, after: true },
      { label: "Total con percepción", value: "S/ 457.37", total: false, after: true },
    ]);
    expect(view.terms).toEqual([{ label: "Forma de pago", value: "Contado" }]);
    expect(view.references).toEqual([{ label: "Guía de remisión", value: "T001-00000088" }]);
  });

  it("shows DIAN's validation, withholdings after the total and the CUFE", () => {
    const view = plain(invoiceView(invoiceOf("co-contenedor.xml"), "es", "es-CO"));
    expect(view.origin).toBe("Colombia · DIAN");
    expect(view.status).toEqual({ ok: true, text: "Validada por la DIAN el 19 de noviembre de 2026, 9:31 a. m." });
    expect(view.seller.fields[0]).toEqual({ label: "NIT", value: "909876543-4" });
    expect(view.lines[0].unit).toBe("94");
    expect(view.totals).toEqual([
      { label: "Subtotal", value: "$ 2.553.500", total: false, after: false },
      { label: "IVA 5 %", value: "$ 58.800", total: false, after: false },
      { label: "IVA 19 %", value: "$ 261.725", total: false, after: false },
      { label: "Total", value: "$ 2.874.025", total: true, after: false },
      { label: "Retención IVA 15 %", value: "$ 48.078,75", total: false, after: true },
      { label: "Retención Renta 2,5 %", value: "$ 63.837,50", total: false, after: true },
    ]);
    expect(view.terms).toContainEqual({ label: "Medio de pago", value: "Consignación bancaria (42)" });
    expect(view.ids[0]).toEqual({
      label: "CUFE",
      value: "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31",
    });
  });

  it("warns about test documents and names the CUFE of the changed invoice", () => {
    const view = plain(invoiceView(invoiceOf("co-nota-debito.xml"), "es", "es-CO"));
    expect(view.warning).toBe("Es un documento de prueba: no tiene efectos tributarios.");
    expect(view.references).toEqual([
      { label: "Motivo", value: "Gastos por cobrar (2)", detail: "Flete de envío a Barranquilla no incluido en la factura" },
      { label: "Modifica a", value: "FV1045", detail: "19 de noviembre de 2026" },
      {
        label: "CUFE",
        value: "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31",
      },
    ]);
  });

  it("shows a CFDI payment as the documents it pays", () => {
    const view = plain(invoiceView(invoiceOf("mx-pago-40.xml"), "es", "es-MX"));
    expect(view.title).toBe("Recibo de pago P-88");
    expect(view.lines).toEqual([]);
    expect(view.totals).toEqual([{ label: "Total pagado", value: "$8,120.00", total: true, after: false }]);
    expect(view.payments).toHaveLength(1);
    expect(view.payments[0].title).toBe("Pago del 30 de noviembre de 2026");
    expect(view.payments[0].fields).toEqual([
      { label: "Importe", value: "$8,120.00" },
      { label: "Forma de pago", value: "Transferencia electrónica de fondos (03)" },
      { label: "Número de operación", value: "SPEI 0778812" },
    ]);
    expect(view.payments[0].documents[0]).toEqual({
      title: "A-1590",
      fields: [
        { label: "Folio fiscal (UUID)", value: "66900451-DE90-4B9E-B26A-2E5B07E0E9EE" },
        { label: "Parcialidad", value: "2" },
        { label: "Saldo anterior", value: "$11,600.00" },
        { label: "Pagado", value: "$5,800.00" },
        { label: "Saldo pendiente", value: "$5,800.00" },
      ],
    });
  });

  it("shows the CFDI stamp and related documents", () => {
    const view = plain(invoiceView(invoiceOf("mx-egreso-40.xml"), "es", "es-MX"));
    expect(view.facts).toContainEqual({ label: "Uso del CFDI", value: "G02" });
    expect(view.facts).toContainEqual({ label: "Lugar de expedición", value: "64000" });
    expect(view.seller.fields).toEqual([
      { label: "RFC", value: "CVM210315KA7" },
      { label: "Régimen fiscal", value: "601" },
    ]);
    expect(view.references).toEqual([
      {
        label: "CFDI relacionado",
        value: "1701AF73-E4B7-424C-B62A-78E761A8BDD1",
        detail: "Nota de crédito de los documentos relacionados (01)",
      },
    ]);
    expect(view.ids).toEqual([
      { label: "Folio fiscal (UUID)", value: "51B09343-428C-431D-A778-3C117C54BE7E" },
      { label: "Fecha de timbrado", value: "27 de noviembre de 2026, 9:15 a.m." },
      { label: "Certificado del emisor", value: "00001000000712345678" },
      { label: "Certificado del SAT", value: "00001000000709876543" },
      { label: "RFC del proveedor de certificación", value: "FCE200101ABA" },
    ]);
  });

  it("shows amounts without a currency on a traslado", () => {
    const view = plain(invoiceView(invoiceOf("mx-traslado-40.xml"), "es", "es-MX"));
    expect(view.title).toBe("Traslado de mercancías T-45");
    expect(view.facts).toContainEqual({ label: "Moneda", value: "No aplica (XXX)" });
    expect(view.totals.map((row) => row.value)).toEqual(["0", "0"]);
  });

  it("speaks Portuguese and English", () => {
    const invoice = invoiceOf("pe-factura.xml");
    const portuguese = plain(invoiceView(invoice, "pt", "pt-BR"));
    expect(portuguese.title).toBe("Fatura F001-00000482");
    expect(portuguese.origin).toBe("Peru · SUNAT");
    expect(portuguese.totals.at(-1)).toEqual({ label: "Total", value: "PEN 2.737,60", total: true, after: false });
    const english = plain(invoiceView(invoice, "en", "en-US"));
    expect(english.title).toBe("Invoice F001-00000482");
    expect(english.facts[0]).toEqual({ label: "Issue date", value: "November 18, 2026, 10:42 AM" });
  });
});

describe("summaries and file names", () => {
  it("sums up an invoice in one line", () => {
    const invoice = invoiceOf("pe-factura.xml");
    expect(documentTitle(invoice, "es")).toBe("Factura F001-00000482");
    expect(plain(invoiceSummary(invoice, "es", "es-PE"))).toBe("Factura F001-00000482 · 18 nov. 2026 · S/ 2,737.60");
    expect(plain(invoiceSummary(invoiceOf("mx-pago-40.xml"), "es", "es-MX"))).toBe("Recibo de pago P-88 · 1 dic 2026 · $8,120.00");
  });

  it("names files after the issuer and the number, without unsafe characters", () => {
    const invoice = invoiceOf("pe-factura.xml");
    expect(fileStem(invoice, "factura")).toBe("20987654326-F001-00000482");
    expect(fileStem({ ...invoice, number: 'A/B:C*D?"E<F>G|H' }, "factura")).toBe("20987654326-A-B-C-D-E-F-G-H");
    expect(fileStem({ ...invoice, number: undefined, seller: {} }, "factura")).toBe("factura");
  });
});
