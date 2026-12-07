import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { invoiceKey, readInvoiceFile, readInvoiceXml, repeatedInvoices } from "./logic";
import type { Invoice, ReadResult } from "./model";

const folder = new URL("./samples/", import.meta.url);

function bytesOf(name: string) {
  return new Uint8Array(readFileSync(new URL(name, folder)));
}

function textOf(name: string) {
  return new TextDecoder().decode(bytesOf(name));
}

function resultOf(name: string): ReadResult {
  const entries = readInvoiceFile(name, bytesOf(name));
  expect(entries).toHaveLength(1);
  return entries[0].result;
}

function invoiceOf(name: string): Invoice {
  const result = resultOf(name);
  if (result.kind !== "invoice") throw new Error(`${name} did not read as an invoice: ${JSON.stringify(result)}`);
  return result.invoice;
}

function invoiceIn(result: ReadResult) {
  if (result.kind !== "invoice") throw new Error(`Expected an invoice: ${JSON.stringify(result)}`);
  return result.invoice;
}

describe("Peru (SUNAT)", () => {
  it("reads a factura saved in ISO-8859-1 with credit terms, installments and a detraction", () => {
    const invoice = invoiceOf("pe-factura.xml");
    expect(invoice).toMatchObject({
      country: "PE",
      type: "invoice",
      typeCode: "01",
      number: "F001-00000482",
      issued: "2026-11-18",
      time: "10:42:15",
      due: "2026-12-18",
      currency: "PEN",
      seller: {
        name: "COMERCIALIZADORA ANDINA DEL SUR S.A.C.",
        tradeName: "ANDINA DEL SUR",
        taxId: { scheme: "RUC", value: "20987654326" },
        address: "AV. EJÉRCITO 1250 OF. 302, URB. LA ESTRELLA, AREQUIPA",
      },
      buyer: {
        name: "DISTRIBUIDORA PACÍFICO NORTE E.I.R.L.",
        taxId: { scheme: "RUC", value: "20991234561" },
        address: "JR. LOS OLIVOS 455, TRUJILLO, LA LIBERTAD",
      },
    });
    expect(invoice.lines).toEqual([
      {
        code: "SRV-MP-01",
        description: "MANTENIMIENTO PREVENTIVO DE MONTACARGAS ELÉCTRICO",
        quantity: 2,
        unit: { code: "ZZ" },
        unitPrice: 450,
        amount: 900,
      },
      {
        code: "BAT-48V",
        description: "BATERÍA DE TRACCIÓN 48 V PARA MONTACARGAS",
        quantity: 1,
        unit: { code: "NIU" },
        unitPrice: 1200,
        discount: 60,
        amount: 1140,
      },
      {
        code: "SRV-RH-02",
        description: "REVISIÓN TÉCNICA DEL SISTEMA HIDRÁULICO",
        quantity: 1,
        unit: { code: "ZZ" },
        unitPrice: 280,
        amount: 280,
      },
    ]);
    expect(invoice.totals).toEqual([
      { kind: "taxable", amount: 2320 },
      { kind: "tax", name: "IGV", rate: 18, amount: 417.6 },
      { kind: "total", amount: 2737.6 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 2320, taxes: 417.6, total: 2737.6 });
    expect(invoice.terms).toEqual({
      form: "credit",
      pending: 2408.6,
      installments: [
        { amount: 1204.3, due: "2026-12-03" },
        { amount: 1204.3, due: "2026-12-18" },
      ],
      detraction: { percent: 12, amount: 329 },
    });
    expect(invoice.references).toEqual([{ kind: "order", id: "OC-2026-0157" }]);
    expect(invoice.notes).toEqual(["SON DOS MIL SETECIENTOS TREINTA Y SIETE CON 60/100 SOLES", "Operación sujeta a detracción"]);
    expect(invoice.ids).toEqual({});
  });

  it("reads a boleta with exonerated goods, the plastic bag tax and a DNI", () => {
    const invoice = invoiceOf("pe-boleta.xml");
    expect(invoice).toMatchObject({
      type: "receipt",
      typeCode: "03",
      number: "B002-00012345",
      seller: { name: "INVERSIONES LOS LAURELES S.A.C.", tradeName: "MINIMARKET LOS LAURELES" },
      buyer: { name: "LUCÍA FERNÁNDEZ QUISPE", taxId: { scheme: "DNI", value: "12345678" } },
      terms: { form: "cash", installments: [] },
    });
    expect(invoice.lines.map((line) => [line.description, line.quantity, line.unitPrice, line.amount])).toEqual([
      ["PAPA AMARILLA", 3.5, 4.2, 14.7],
      ["GALLETAS DE AVENA Y PASAS X 6 UNIDADES", 2, 4.2373, 8.47],
      ["BOLSA PLÁSTICA", 2, 0.0847, 0.17],
    ]);
    expect(invoice.totals).toEqual([
      { kind: "taxable", amount: 8.64 },
      { kind: "exonerated", amount: 14.7 },
      { kind: "tax", name: "IGV", rate: 18, amount: 1.56 },
      { kind: "tax", name: "ICBPER", amount: 1 },
      { kind: "total", amount: 25.9 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 23.34, taxes: 2.56, total: 25.9 });
  });

  it("reads a factura with a free item, a global discount, a perception and a despatch guide", () => {
    const invoice = invoiceOf("pe-factura-percepcion.xml");
    expect(invoice).toMatchObject({
      type: "invoice",
      number: "F001-00000495",
      issued: "2026-11-24",
      time: "16:05:40",
      terms: { form: "cash", installments: [] },
      references: [{ kind: "despatch", id: "T001-00000088" }],
    });
    expect(invoice.lines).toEqual([
      {
        code: "CEM-PT1-42",
        description: "CEMENTO PORTLAND TIPO I X 42.5 KG",
        quantity: 16,
        unit: { code: "NIU" },
        unitPrice: 25,
        amount: 400,
      },
      {
        code: "IMP-AC-04",
        description: "IMPERMEABILIZANTE ACRÍLICO BALDE 4 L (BONIFICACIÓN)",
        quantity: 1,
        unit: { code: "NIU" },
        unitPrice: 15,
        amount: 15,
        free: true,
      },
    ]);
    expect(invoice.totals).toEqual([
      { kind: "discount", amount: 20 },
      { kind: "taxable", amount: 380 },
      { kind: "tax", name: "IGV", rate: 18, amount: 68.4 },
      { kind: "total", amount: 448.4 },
      { kind: "free", amount: 15, after: true },
      { kind: "perception", amount: 8.97, after: true },
      { kind: "withPerception", amount: 457.37, after: true },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 400, discount: 20, taxes: 68.4, total: 448.4 });
    expect(invoice.notes).toEqual([
      "SON CUATROCIENTOS CUARENTA Y OCHO CON 40/100 SOLES",
      "TRANSFERENCIA GRATUITA DE UN BIEN Y/O SERVICIO PRESTADO GRATUITAMENTE",
      "COMPROBANTE DE PERCEPCIÓN",
    ]);
  });

  it("shows global charges that raise the taxable amount", () => {
    const xml = textOf("pe-factura-percepcion.xml")
      .replace("<cbc:ChargeIndicator>false</cbc:ChargeIndicator>", "<cbc:ChargeIndicator>true</cbc:ChargeIndicator>")
      .replace(">02</cbc:AllowanceChargeReasonCode>", ">49</cbc:AllowanceChargeReasonCode>")
      .replace(">380.00</cbc:TaxableAmount>", ">420.00</cbc:TaxableAmount>");
    const invoice = invoiceIn(readInvoiceXml(xml));
    expect(invoice.totals.slice(0, 2)).toEqual([
      { kind: "charge", amount: 20 },
      { kind: "taxable", amount: 420 },
    ]);
    expect(invoice.summary.subtotal).toBe(420);
  });

  it("reads credit and debit notes with their reason and the document they change", () => {
    expect(invoiceOf("pe-nota-credito.xml")).toMatchObject({
      type: "credit",
      typeCode: "07",
      number: "FC01-00000031",
      reason: { code: "07", name: "Devolución por ítem", text: "DEVOLUCIÓN DE BATERÍA POR FALLA DE FÁBRICA" },
      references: [{ kind: "modifies", id: "F001-00000482", type: { code: "01", name: "Factura" } }],
      summary: { subtotal: 1140, taxes: 205.2, total: 1345.2 },
    });
    const debit = invoiceOf("pe-nota-debito.xml");
    expect(debit).toMatchObject({
      type: "debit",
      typeCode: "08",
      number: "FD01-00000007",
      reason: { code: "02", name: "Aumento en el valor" },
      references: [{ kind: "modifies", id: "F001-00000482" }],
      summary: { total: 177 },
    });
    expect(debit.lines[0]).toMatchObject({ quantity: 2, unit: { code: "HUR" }, unitPrice: 75, amount: 150 });
  });

  it("recognizes SUNAT's receipt (CDR) and does not treat it as an invoice", () => {
    expect(resultOf("pe-cdr.xml")).toEqual({
      kind: "receipt",
      receipt: {
        authority: "SUNAT",
        reference: "F001-00000482",
        issuer: "20987654326",
        status: "accepted",
        code: "0",
        description: "La Factura numero F001-00000482, ha sido aceptada",
        date: "2026-11-18",
        time: "10:42:31",
      },
    });
  });

  it("reads observed and rejected receipts", () => {
    const cdr = textOf("pe-cdr.xml");
    const observed = cdr.replace("</cbc:ResponseTime>", "</cbc:ResponseTime><cbc:Note>4332 - Observación de ejemplo</cbc:Note>");
    expect(readInvoiceXml(observed)).toMatchObject({ kind: "receipt", receipt: { status: "observed", code: "0" } });
    const rejected = cdr.replace("<cbc:ResponseCode>0</cbc:ResponseCode>", "<cbc:ResponseCode>2335</cbc:ResponseCode>");
    expect(readInvoiceXml(rejected)).toMatchObject({ kind: "receipt", receipt: { status: "rejected", code: "2335" } });
  });

  it("says when a SUNAT document uses the old UBL 2.0 format", () => {
    const old = textOf("pe-nota-credito.xml").replace("<cbc:UBLVersionID>2.1</cbc:UBLVersionID>", "<cbc:UBLVersionID>2.0</cbc:UBLVersionID>");
    expect(old).not.toBe(textOf("pe-nota-credito.xml"));
    expect(readInvoiceXml(old)).toEqual({ kind: "problem", problem: "old" });
  });
});

describe("Mexico (SAT, CFDI)", () => {
  it("reads a CFDI 4.0 ingreso with discounts and its fiscal stamp", () => {
    const invoice = invoiceOf("mx-ingreso-40.xml");
    expect(invoice).toMatchObject({
      country: "MX",
      type: "invoice",
      typeCode: "I",
      number: "A-1587",
      issued: "2026-11-20",
      time: "12:34:56",
      currency: "MXN",
      place: "64000",
      use: { code: "G03", name: "Gastos en general" },
      seller: { name: "COMERCIALIZADORA VALLE MEXICANO", taxId: { scheme: "RFC", value: "CVM210315KA7" }, regime: { code: "601" } },
      buyer: {
        name: "JUAN SOTO ARELLANO",
        taxId: { scheme: "RFC", value: "SOAJ850412ABA" },
        postalCode: "06700",
        regime: { code: "612" },
      },
      terms: {
        means: { code: "03", name: "Transferencia electrónica de fondos" },
        method: { code: "PUE", name: "Pago en una sola exhibición" },
        conditions: "Contado",
      },
      ids: {
        uuid: { label: "UUID", value: "1701AF73-E4B7-424C-B62A-78E761A8BDD1" },
        stamped: { date: "2026-11-20", time: "12:35:10" },
        issuerCertificate: "00001000000712345678",
        authorityCertificate: "00001000000709876543",
        certifier: "FCE200101ABA",
      },
    });
    expect(invoice.lines[1]).toEqual({
      code: "MOU-INL",
      description: "Mouse inalámbrico & receptor USB",
      quantity: 2,
      unit: { code: "H87", name: "Pieza" },
      unitPrice: 750,
      discount: 75,
      amount: 1500,
    });
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 12500 },
      { kind: "discount", amount: 625 },
      { kind: "tax", name: "IVA", rate: 16, amount: 1900 },
      { kind: "total", amount: 13775 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 12500, discount: 625, taxes: 1900, total: 13775 });
  });

  it("reads an egreso with the CFDI it relates to", () => {
    expect(invoiceOf("mx-egreso-40.xml")).toMatchObject({
      type: "credit",
      typeCode: "E",
      number: "NC-214",
      use: { code: "G02" },
      references: [
        {
          kind: "related",
          uuid: "1701AF73-E4B7-424C-B62A-78E761A8BDD1",
          relation: { code: "01", name: "Nota de crédito de los documentos relacionados" },
        },
      ],
      summary: { subtotal: 500, taxes: 80, total: 580 },
    });
  });

  it("reads a traslado without a currency", () => {
    const invoice = invoiceOf("mx-traslado-40.xml");
    expect(invoice).toMatchObject({ type: "transfer", typeCode: "T", currency: "XXX", summary: { total: 0 } });
    expect(invoice.lines.map((line) => line.quantity)).toEqual([25, 60]);
  });

  it("summarizes a Pagos 2.0 payment and each document it pays", () => {
    const invoice = invoiceOf("mx-pago-40.xml");
    expect(invoice).toMatchObject({
      type: "payment",
      typeCode: "P",
      number: "P-88",
      use: { code: "CP01" },
      lines: [],
      totals: [],
      paidTotal: 8120,
      summary: { total: 8120 },
    });
    expect(invoice.payments).toEqual([
      {
        date: "2026-11-30",
        time: "12:00:00",
        means: { code: "03", name: "Transferencia electrónica de fondos" },
        currency: "MXN",
        amount: 8120,
        operation: "SPEI 0778812",
        documents: [
          {
            uuid: "66900451-DE90-4B9E-B26A-2E5B07E0E9EE",
            series: "A",
            folio: "1590",
            currency: "MXN",
            installment: 2,
            previousBalance: 11600,
            paid: 5800,
            balance: 5800,
          },
          {
            uuid: "2C673F0E-96FB-425A-A156-5E8EA467A2FC",
            series: "A",
            folio: "1602",
            currency: "MXN",
            installment: 1,
            previousBalance: 2320,
            paid: 2320,
            balance: 0,
          },
        ],
      },
    ]);
  });

  it("reads CFDI 3.3 with withholdings and a Pagos 1.0 payment", () => {
    const invoice = invoiceOf("mx-ingreso-33.xml");
    expect(invoice).toMatchObject({
      number: "H-331",
      seller: { name: "MARÍA LUNA PÉREZ", taxId: { value: "LUPM9006187N3" } },
      terms: { means: { code: "99", name: "Por definir" }, method: { code: "PPD" } },
      ids: { uuid: { value: "00EBF232-3742-4A9E-A815-89EEBD5D1CA3" } },
    });
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 10000 },
      { kind: "tax", name: "IVA", rate: 16, amount: 1600 },
      { kind: "withholding", name: "ISR", amount: 1000 },
      { kind: "withholding", name: "IVA", amount: 1066.67 },
      { kind: "total", amount: 9533.33 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 10000, taxes: 1600, withheld: 2066.67, total: 9533.33 });

    const payment = invoiceOf("mx-pago-33.xml");
    expect(payment).toMatchObject({ type: "payment", number: "RP-12", paidTotal: 5000 });
    expect(payment.payments[0]).toMatchObject({
      date: "2022-04-05",
      amount: 5000,
      operation: "SPEI 4411902",
      documents: [{ uuid: "00EBF232-3742-4A9E-A815-89EEBD5D1CA3", installment: 1, previousBalance: 9533.33, paid: 5000, balance: 4533.33 }],
    });
  });

  it("says when a CFDI uses a version older than 3.3", () => {
    const old = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/3" version="3.2" serie="A" folio="17" fecha="2016-05-10T10:00:00" subTotal="100.00" total="116.00" tipoDeComprobante="ingreso" formaDePago="Pago en una sola exhibición" metodoDePago="03" LugarExpedicion="Monterrey" Moneda="MXN">
  <cfdi:Emisor rfc="CVM210315KA7" nombre="COMERCIALIZADORA VALLE MEXICANO"/>
  <cfdi:Receptor rfc="SOAJ850412ABA" nombre="JUAN SOTO ARELLANO"/>
  <cfdi:Conceptos><cfdi:Concepto cantidad="1" unidad="Pieza" descripcion="Cable USB" valorUnitario="100.00" importe="100.00"/></cfdi:Conceptos>
  <cfdi:Impuestos totalImpuestosTrasladados="16.00"/>
</cfdi:Comprobante>`;
    expect(readInvoiceXml(old)).toEqual({ kind: "problem", problem: "old" });
  });
});

describe("Colombia (DIAN)", () => {
  it("reads a factura with two VAT rates, withholdings and the CUFE", () => {
    const invoice = invoiceOf("co-factura.xml");
    expect(invoice).toMatchObject({
      country: "CO",
      type: "invoice",
      typeCode: "01",
      number: "FV1045",
      issued: "2026-11-19",
      time: "09:30:12",
      due: "2026-12-19",
      currency: "COP",
      seller: {
        name: "Tostadora Montaña Andina S.A.S.",
        tradeName: "Café Montaña Andina",
        taxId: { scheme: "NIT", value: "909876543-4" },
        address: "Carrera 43A # 14-109, oficina 502, Medellín, Antioquia",
      },
      buyer: { name: "Distribuidora Caribe Express S.A.S.", taxId: { scheme: "NIT", value: "909123456-0" } },
      terms: { form: "credit", means: { code: "42", name: "Consignación bancaria" }, due: "2026-12-19" },
      references: [{ kind: "order", id: "OC-7781" }],
    });
    expect(invoice.lines[1]).toEqual({
      code: "MOL-PRO-64",
      description: "Molino de café eléctrico profesional de muelas cónicas",
      quantity: 1,
      unit: { code: "94" },
      unitPrice: 1450000,
      discount: 72500,
      amount: 1377500,
    });
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 2553500 },
      { kind: "tax", name: "IVA", rate: 5, amount: 58800 },
      { kind: "tax", name: "IVA", rate: 19, amount: 261725 },
      { kind: "total", amount: 2874025 },
      { kind: "withholding", name: "ReteIVA", rate: 15, amount: 48078.75, after: true },
      { kind: "withholding", name: "ReteRenta", rate: 2.5, amount: 63837.5, after: true },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 2553500, discount: 0, taxes: 320525, withheld: 111916.25, total: 2874025 });
    expect(invoice.ids.uuid?.label).toBe("CUFE");
    expect(invoice.ids.validation).toBeUndefined();
  });

  it("opens the AttachedDocument container and keeps DIAN's validation", () => {
    const inside = invoiceOf("co-contenedor.xml");
    const alone = invoiceOf("co-factura.xml");
    expect(inside.ids.validation).toEqual({ status: "validated", date: "2026-11-19", time: "09:31:05" });
    expect({ ...inside, ids: { ...inside.ids, validation: undefined } }).toEqual({ ...alone, ids: { ...alone.ids, validation: undefined } });
  });

  it("marks a container DIAN rejected", () => {
    const rejected = textOf("co-contenedor.xml").replace(
      "<cbc:ValidationResultCode>02</cbc:ValidationResultCode>",
      "<cbc:ValidationResultCode>04</cbc:ValidationResultCode>",
    );
    expect(invoiceIn(readInvoiceXml(rejected)).ids.validation).toEqual({ status: "rejected", date: "2026-11-19", time: "09:31:05" });
  });

  it("uses the embedded response when the container has no verification result", () => {
    const withoutResult = textOf("co-contenedor.xml").replace(/<cac:ResultOfVerification>[\s\S]*?<\/cac:ResultOfVerification>/, "");
    expect(withoutResult).not.toContain("ResultOfVerification");
    expect(invoiceIn(readInvoiceXml(withoutResult)).ids.validation).toEqual({
      status: "validated",
      date: "2026-11-19",
      time: "09:31:05",
    });
  });

  it("does not open a container that holds something other than a DIAN invoice", () => {
    const other = textOf("co-contenedor.xml").replace(
      /<cbc:Description><!\[CDATA\[<\?xml[\s\S]*?<\/Invoice>\]\]><\/cbc:Description>/,
      "<cbc:Description><![CDATA[<Order xmlns=\"urn:oasis:names:specification:ubl:schema:xsd:Order-2\"/>]]></cbc:Description>",
    );
    expect(other).not.toContain("</Invoice>");
    expect(readInvoiceXml(other)).toEqual({ kind: "problem", problem: "unknown" });
  });

  it("reads credit and debit notes with the CUDE and flags test documents", () => {
    expect(invoiceOf("co-nota-credito.xml")).toMatchObject({
      type: "credit",
      typeCode: "91",
      number: "NC88",
      reason: { code: "1", text: "Devolución de dos bolsas con el empaque dañado" },
      references: [{ kind: "modifies", id: "FV1045", date: "2026-11-19" }],
      summary: { total: 205800 },
      ids: { uuid: { label: "CUDE" } },
    });
    const debit = invoiceOf("co-nota-debito.xml");
    expect(debit).toMatchObject({ type: "debit", typeCode: "92", number: "ND12", reason: { code: "2", name: "Gastos por cobrar" } });
    expect(debit.ids.testing).toBe(true);
    expect(invoiceOf("co-nota-credito.xml").ids.testing).toBeUndefined();
  });

  it("recognizes DIAN's response and does not treat it as an invoice", () => {
    expect(resultOf("co-respuesta.xml")).toEqual({
      kind: "receipt",
      receipt: {
        authority: "DIAN",
        reference: "FV1045",
        issuer: "909876543",
        uuid: "b68f1499e9dbf3cc28db03669831ff953c3ad8f5ceee72511eb5d627b62d76727e51ca8fe9cfe0b61dbe5d53fb5afa31",
        status: "accepted",
        code: "02",
        description: "Documento validado por la DIAN",
        date: "2026-11-19",
        time: "09:31:05",
      },
    });
  });
});

describe("readInvoiceFile", () => {
  it("reads every invoice inside a ZIP", () => {
    const zip = zipSync({
      "peru/pe-factura.xml": bytesOf("pe-factura.xml"),
      "peru/R-pe-factura.xml": bytesOf("pe-cdr.xml"),
      "mx-ingreso-40.xml": bytesOf("mx-ingreso-40.xml"),
      "factura.pdf": strToU8("%PDF-1.7"),
    });
    const entries = readInvoiceFile("noviembre.zip", zip);
    expect(entries.map((entry) => [entry.name, entry.container, entry.result.kind])).toEqual([
      ["pe-factura.xml", "noviembre.zip", "invoice"],
      ["R-pe-factura.xml", "noviembre.zip", "receipt"],
      ["mx-ingreso-40.xml", "noviembre.zip", "invoice"],
    ]);
    expect(invoiceIn(entries[0].result).seller.address).toContain("EJÉRCITO");
  });

  it("passes on ZIP problems", () => {
    expect(readInvoiceFile("vacio.zip", zipSync({}))).toEqual([
      { name: "vacio.zip", container: undefined, result: { kind: "problem", problem: "emptyZip" } },
    ]);
  });
});

describe("readInvoiceXml", () => {
  it.each([
    ["a web page", "<html><body><p>Factura</p></body></html>"],
    ["an RSS feed", '<rss version="2.0"><channel/></rss>'],
    [
      "a SUNAT daily summary",
      '<SummaryDocuments xmlns="urn:sunat:names:specification:ubl:peru:schema:xsd:SummaryDocuments-1"><cbc:ID xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">RC-20261130-1</cbc:ID></SummaryDocuments>',
    ],
    [
      "a European UBL invoice",
      '<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cbc:CustomizationID>urn:cen.eu:en16931:2017</cbc:CustomizationID><cbc:ID>INV-12</cbc:ID></Invoice>',
    ],
    ["a CFDI retention", '<retenciones:Retenciones xmlns:retenciones="http://www.sat.gob.mx/esquemas/retencionpago/2" Version="2.0"/>'],
  ])("does not mistake %s for an invoice", (_, xml) => {
    expect(readInvoiceXml(xml)).toEqual({ kind: "problem", problem: "unknown" });
  });

  it("reports damaged files and document type definitions as unreadable", () => {
    const whole = textOf("mx-ingreso-40.xml");
    expect(readInvoiceXml(whole.slice(0, whole.length / 2))).toEqual({ kind: "problem", problem: "broken" });
    expect(readInvoiceXml(`<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "a">]><r>&a;</r>`)).toEqual({
      kind: "problem",
      problem: "broken",
    });
    expect(readInvoiceXml("")).toEqual({ kind: "problem", problem: "broken" });
  });

  it("forgives blank lines before the XML declaration", () => {
    expect(invoiceIn(readInvoiceXml(`\r\n  ${textOf("mx-egreso-40.xml")}`)).number).toBe("NC-214");
  });
});

describe("invoiceKey", () => {
  it("matches the same invoice read from different files and tells others apart", () => {
    const keys = [
      "pe-factura.xml",
      "pe-factura-percepcion.xml",
      "pe-boleta.xml",
      "pe-nota-credito.xml",
      "pe-nota-debito.xml",
      "mx-ingreso-40.xml",
      "mx-egreso-40.xml",
      "mx-traslado-40.xml",
      "mx-pago-40.xml",
      "mx-ingreso-33.xml",
      "mx-pago-33.xml",
      "co-factura.xml",
      "co-nota-credito.xml",
      "co-nota-debito.xml",
    ].map((name) => invoiceKey(invoiceOf(name)));
    expect(new Set(keys).size).toBe(keys.length);
    expect(invoiceKey(invoiceOf("co-contenedor.xml"))).toBe(invoiceKey(invoiceOf("co-factura.xml")));
  });
});

describe("repeatedInvoices", () => {
  it("keeps one copy of each invoice and prefers the one DIAN validated", () => {
    const bare = { id: "a", invoice: invoiceOf("co-factura.xml") };
    const container = { id: "b", invoice: invoiceOf("co-contenedor.xml") };
    const again = { id: "c", invoice: invoiceOf("co-factura.xml") };
    const other = { id: "d", invoice: invoiceOf("pe-factura.xml") };
    expect([...repeatedInvoices([bare, other, container, again])].sort()).toEqual(["a", "c"]);
    expect([...repeatedInvoices([container, bare])]).toEqual(["a"]);
    expect([...repeatedInvoices([other, { ...other, id: "e" }])]).toEqual(["e"]);
    expect(repeatedInvoices([bare, other]).size).toBe(0);
  });
});
