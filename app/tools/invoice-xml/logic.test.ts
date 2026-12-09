import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { flatTed } from "./chile";
import { invoiceKey, readInvoiceFile, readInvoiceXml, repeatedInvoices } from "./logic";
import { stampChain } from "./mexico";
import type { Invoice, ReadResult } from "./model";
import { parseXml } from "./xml";

const folder = new URL("./samples/", import.meta.url);

function bytesOf(name: string) {
  return new Uint8Array(readFileSync(new URL(name, folder)));
}

function textOf(name: string) {
  return new TextDecoder().decode(bytesOf(name));
}

function latin1Of(name: string) {
  return new TextDecoder("latin1").decode(bytesOf(name));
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

function bareNfe() {
  const whole = textOf("br-nfe-proc.xml");
  return whole.slice(whole.indexOf("<NFe "), whole.indexOf("</NFe>") + "</NFe>".length);
}

function bareSri() {
  const whole = textOf("ec-autorizacion-factura.xml");
  return whole.slice(whole.indexOf("<![CDATA[") + "<![CDATA[".length, whole.indexOf("]]>"));
}

function readOne(xml: string): ReadResult {
  const results = readInvoiceXml(xml);
  expect(results).toHaveLength(1);
  return results[0];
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
    expect(invoice.ids).toEqual({
      qr: "20987654326|01|F001|00000482|417.60|2737.60|2026-11-18|6|20991234561|1RlL6/YVb3P60WAFV2sotU34XkE=",
      digest: "1RlL6/YVb3P60WAFV2sotU34XkE=",
    });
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
    const invoice = invoiceIn(readOne(xml));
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
    expect(readOne(observed)).toMatchObject({ kind: "receipt", receipt: { status: "observed", code: "0" } });
    const rejected = cdr.replace("<cbc:ResponseCode>0</cbc:ResponseCode>", "<cbc:ResponseCode>2335</cbc:ResponseCode>");
    expect(readOne(rejected)).toMatchObject({ kind: "receipt", receipt: { status: "rejected", code: "2335" } });
  });

  it("says when a SUNAT document uses the old UBL 2.0 format", () => {
    const old = textOf("pe-nota-credito.xml").replace("<cbc:UBLVersionID>2.1</cbc:UBLVersionID>", "<cbc:UBLVersionID>2.0</cbc:UBLVersionID>");
    expect(old).not.toBe(textOf("pe-nota-credito.xml"));
    expect(readOne(old)).toEqual({ kind: "problem", problem: "old" });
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

  it("adds the local taxes of the implocal complement so the total adds up", () => {
    const xml = textOf("mx-ingreso-40.xml")
      .replace('xmlns:cfdi="http://www.sat.gob.mx/cfd/4"', 'xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:implocal="http://www.sat.gob.mx/implocal"')
      .replace('Total="13775.00"', 'Total="14071.87"')
      .replace(
        "</cfdi:Complemento>",
        '<implocal:ImpuestosLocales version="1.0" TotaldeRetenciones="59.38" TotaldeTraslados="356.25"><implocal:RetencionesLocales ImpLocRetenido="5 al millar" TasadeRetencion="0.50" Importe="59.38"/><implocal:TrasladosLocales ImpLocTrasladado="ISH" TasadeTraslado="3.00" Importe="356.25"/></implocal:ImpuestosLocales></cfdi:Complemento>',
      );
    const invoice = invoiceIn(readOne(xml));
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 12500 },
      { kind: "discount", amount: 625 },
      { kind: "tax", name: "IVA", rate: 16, amount: 1900 },
      { kind: "tax", name: "ISH", rate: 3, amount: 356.25 },
      { kind: "withholding", name: "5 al millar", rate: 0.5, amount: 59.38 },
      { kind: "total", amount: 14071.87 },
    ]);
    const { subtotal = 0, discount = 0, taxes = 0, withheld = 0, total } = invoice.summary;
    expect(subtotal - discount + taxes - withheld).toBeCloseTo(total ?? 0, 2);
  });

  it("says when a CFDI uses a version older than 3.3", () => {
    const old = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/3" version="3.2" serie="A" folio="17" fecha="2016-05-10T10:00:00" subTotal="100.00" total="116.00" tipoDeComprobante="ingreso" formaDePago="Pago en una sola exhibición" metodoDePago="03" LugarExpedicion="Monterrey" Moneda="MXN">
  <cfdi:Emisor rfc="CVM210315KA7" nombre="COMERCIALIZADORA VALLE MEXICANO"/>
  <cfdi:Receptor rfc="SOAJ850412ABA" nombre="JUAN SOTO ARELLANO"/>
  <cfdi:Conceptos><cfdi:Concepto cantidad="1" unidad="Pieza" descripcion="Cable USB" valorUnitario="100.00" importe="100.00"/></cfdi:Conceptos>
  <cfdi:Impuestos totalImpuestosTrasladados="16.00"/>
</cfdi:Comprobante>`;
    expect(readOne(old)).toEqual({ kind: "problem", problem: "old" });
  });

  it("keeps what the printed CFDI needs: the SAT's QR, the query and the seals", () => {
    const { ids } = invoiceOf("mx-ingreso-40.xml");
    expect(ids.qr).toBe(
      "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=1701AF73-E4B7-424C-B62A-78E761A8BDD1&re=CVM210315KA7&rr=SOAJ850412ABA&tt=13775.0&fe=63OYYA==",
    );
    expect(ids.sat).toEqual({ uuid: "1701AF73-E4B7-424C-B62A-78E761A8BDD1", issuer: "CVM210315KA7", receiver: "SOAJ850412ABA", total: "13775.0", seal: "63OYYA==" });
    expect(ids.seals?.issuer).toMatch(/^FwBfP5G2.*63OYYA==$/);
    expect(ids.seals?.authority).toBe("ZmFrZSBzZWxsbyBkZWwgU0FUIHBhcmEgdW4gZWplbXBsbyBkZSBwcnVlYmEu");
    expect(ids.seals?.chain).toMatch(/^\|\|1\.1\|1701AF73-E4B7-424C-B62A-78E761A8BDD1\|2026-11-20T12:35:10\|FCE200101ABA\|FwBfP5G2.*63OYYA==\|00001000000709876543\|\|$/);
    expect(invoiceOf("mx-pago-40.xml").ids.sat?.total).toBe("0.0");
  });

  it("leaves out the SAT query when a value would not pass the SAT's format", () => {
    const income = textOf("mx-ingreso-40.xml");
    expect(invoiceIn(readOne(income.replace('Rfc="SOAJ850412ABA"', 'Rfc="SOAJ8504"'))).ids.sat).toBeUndefined();
    expect(invoiceIn(readOne(income.replace(/ Sello="[^"]*"/, ""))).ids.qr).toBeUndefined();
  });
});

describe("stampChain", () => {
  const stamp = (attributes: string) =>
    parseXml(`<tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" ${attributes} SelloSAT="SELLOSAT"/>`);
  const ids = 'UUID="ad662d33-6934-459c-a128-bdf0393e0f44" FechaTimbrado="2001-12-17T09:30:47" RfcProvCertif="AAA010101AAA"';

  it("writes the original chain of the stamp as the SAT's XSLT does", () => {
    expect(stampChain(stamp(`Version="1.1" ${ids} SelloCFD="SELLO+CFD/FAKE==" NoCertificadoSAT="12345678901234567890"`))).toBe(
      "||1.1|ad662d33-6934-459c-a128-bdf0393e0f44|2001-12-17T09:30:47|AAA010101AAA|SELLO+CFD/FAKE==|12345678901234567890||",
    );
    expect(
      stampChain(stamp(`Version="1.1" ${ids} Leyenda="  Texto   de&#9;prueba&#10;SAT &amp; Ñ  " SelloCFD="  SELLO+CFD/FAKE==  " NoCertificadoSAT="12345678901234567890"`)),
    ).toBe("||1.1|ad662d33-6934-459c-a128-bdf0393e0f44|2001-12-17T09:30:47|AAA010101AAA|Texto de prueba SAT & Ñ|SELLO+CFD/FAKE==|12345678901234567890||");
    expect(stampChain(stamp(`Version="1.1" ${ids} Leyenda="" SelloCFD="SELLO+CFD/FAKE==" NoCertificadoSAT="12345678901234567890"`))).toBe(
      "||1.1|ad662d33-6934-459c-a128-bdf0393e0f44|2001-12-17T09:30:47|AAA010101AAA||SELLO+CFD/FAKE==|12345678901234567890||",
    );
    expect(stampChain(stamp(`Version="1.1" ${ids} Leyenda="&#160;Texto&#160;&#160;con NBSP " SelloCFD="SELLO+CFD/FAKE==" NoCertificadoSAT="12345678901234567890"`))).toBe(
      "||1.1|ad662d33-6934-459c-a128-bdf0393e0f44|2001-12-17T09:30:47|AAA010101AAA|\u00a0Texto\u00a0\u00a0con NBSP|SELLO+CFD/FAKE==|12345678901234567890||",
    );
  });

  it("follows the 1.0 stamp and its lowercase names", () => {
    expect(
      stampChain(
        stamp('version="1.0" UUID="ad662d33-6934-459c-a128-bdf0393e0f44" FechaTimbrado="2013-12-17T09:30:47" selloCFD="SELLO+CFD/FAKE==" noCertificadoSAT="12345678901234567890"'),
      ),
    ).toBe("||1.0|ad662d33-6934-459c-a128-bdf0393e0f44|2013-12-17T09:30:47|SELLO+CFD/FAKE==|12345678901234567890||");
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
    expect(invoiceIn(readOne(rejected)).ids.validation).toEqual({ status: "rejected", date: "2026-11-19", time: "09:31:05" });
  });

  it("uses the embedded response when the container has no verification result", () => {
    const withoutResult = textOf("co-contenedor.xml").replace(/<cac:ResultOfVerification>[\s\S]*?<\/cac:ResultOfVerification>/, "");
    expect(withoutResult).not.toContain("ResultOfVerification");
    expect(invoiceIn(readOne(withoutResult)).ids.validation).toEqual({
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
    expect(readOne(other)).toEqual({ kind: "problem", problem: "unknown" });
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

describe("Brazil (SEFAZ, NF-e)", () => {
  it("reads an authorized NF-e with its protocol, the IPI on top and the taxes already in the price", () => {
    const invoice = invoiceOf("br-nfe-proc.xml");
    expect(invoice).toMatchObject({
      country: "BR",
      type: "invoice",
      typeCode: "55",
      typeName: "NF-e",
      number: "4821",
      series: "1",
      nature: { name: "VENDA DE PRODUCAO DO ESTABELECIMENTO", detail: "Saída" },
      issued: "2026-11-18",
      time: "09:42:10",
      currency: "BRL",
      seller: {
        name: "SUPORTES SERRA AZUL INDUSTRIA E COMERCIO LTDA",
        tradeName: "SERRA AZUL SUPORTES",
        taxId: { scheme: "CNPJ", value: "41.827.365/0001-71" },
        stateRegistration: "418273651050",
        address: "AVENIDA DOS ESTADOS, 1450, VILA INDUSTRIAL, SAO PAULO, SP",
        postalCode: "03181-000",
        regime: { code: "3", name: "Regime Normal" },
      },
      buyer: {
        name: "DISTRIBUIDORA HORIZONTE DE FERRAGENS LTDA",
        taxId: { scheme: "CNPJ", value: "29.648.153/0001-21" },
        stateRegistration: "0623178450016",
        address: "RUA DOS INCONFIDENTES, 820, GALPAO 2, FUNCIONARIOS, BELO HORIZONTE, MG",
        postalCode: "30140-120",
      },
      terms: {
        form: "credit",
        means: { code: "15", name: "Boleto Bancário" },
        installments: [
          { amount: 3062.75, due: "2026-12-18" },
          { amount: 3062.75, due: "2027-01-17" },
        ],
      },
      references: [],
      notes: ["PEDIDO DO CLIENTE 7781. ENTREGA NO GALPAO 2, DE SEGUNDA A SEXTA DAS 8H AS 17H."],
      ids: {
        accessKey: "35261141827365000171550010000048211730159485",
        authorization: "135260001234567",
        validation: { status: "validated", date: "2026-11-18", time: "09:42:31" },
      },
    });
    expect(invoice.lines).toEqual([
      {
        code: "SA-1020",
        description: "SUPORTE DE ACO GALVANIZADO 20 CM\nLOTE 2611-A",
        quantity: 200,
        unit: { name: "UN" },
        unitPrice: 18.5,
        discount: 185,
        amount: 3700,
      },
      {
        code: "PF-0816",
        description: "PARAFUSO SEXTAVADO 8 X 16 MM CAIXA COM 100",
        quantity: 50,
        unit: { name: "CX" },
        unitPrice: 42,
        amount: 2100,
      },
    ]);
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 5800 },
      { kind: "discount", amount: 185 },
      { kind: "freight", amount: 150 },
      { kind: "tax", name: "IPI", rate: 10, amount: 360.5 },
      { kind: "total", amount: 6125.5 },
      { kind: "included", name: "ICMS", rate: 12, amount: 691.8, after: true },
      { kind: "included", name: "PIS", amount: 81.23, after: true },
      { kind: "included", name: "COFINS", amount: 374.16, after: true },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 5800, discount: 185, taxes: 360.5, total: 6125.5 });
    expect(invoice.ids.testing).toBeUndefined();
  });

  it("reads a bare NF-e de devolução and the NF-e it returns", () => {
    const invoice = invoiceOf("br-nfe-devolucao.xml");
    expect(invoice).toMatchObject({
      type: "credit",
      typeCode: "55",
      typeName: "NF-e de devolução",
      number: "917",
      series: "2",
      seller: { name: "DISTRIBUIDORA HORIZONTE DE FERRAGENS LTDA" },
      buyer: { name: "SUPORTES SERRA AZUL INDUSTRIA E COMERCIO LTDA" },
      terms: { means: { code: "90", name: "Sem Pagamento" }, installments: [] },
      references: [{ kind: "related", uuid: "35261141827365000171550010000048211730159485" }],
      ids: { accessKey: "31261129648153000121550020000009171508293610" },
    });
    expect(invoice.terms.form).toBeUndefined();
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 370 },
      { kind: "discount", amount: 18.5 },
      { kind: "tax", name: "IPI devolvido", amount: 36.05 },
      { kind: "total", amount: 387.55 },
      { kind: "included", name: "ICMS", rate: 12, amount: 42.18, after: true },
    ]);
    expect(invoice.ids.validation).toBeUndefined();
    expect(invoice.ids.authorization).toBeUndefined();
  });

  it("reads an NFC-e issued in the test environment", () => {
    const invoice = invoiceOf("br-nfce.xml");
    expect(invoice).toMatchObject({
      type: "receipt",
      typeCode: "65",
      typeName: "NFC-e",
      number: "15204",
      seller: { taxId: { scheme: "CNPJ", value: "53.719.284/0001-37" }, regime: { code: "1", name: "Simples Nacional" } },
      buyer: { taxId: { scheme: "CPF", value: "482.915.736-46" } },
      terms: { form: "cash", means: { code: "01", name: "Dinheiro" } },
      notes: ["TRIBUTOS TOTAIS INCIDENTES (LEI FEDERAL 12.741/2012): R$ 11,42"],
      ids: {
        accessKey: "41261153719284000137650030000152041264738105",
        authorization: "141260000154321",
        validation: { status: "validated", date: "2026-11-21", time: "18:07:46" },
        testing: true,
      },
    });
    expect(invoice.totals).toEqual([
      { kind: "subtotal", amount: 62.98 },
      { kind: "discount", amount: 1.1 },
      { kind: "total", amount: 61.88 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 62.98, discount: 1.1, total: 61.88 });
  });

  it("marks an NF-e whose use was denied", () => {
    const denied = textOf("br-nfe-proc.xml")
      .replace("<cStat>100</cStat>", "<cStat>110</cStat>")
      .replace("<xMotivo>Autorizado o uso da NF-e</xMotivo>", "<xMotivo>Uso Denegado</xMotivo>");
    expect(invoiceIn(readOne(denied)).ids.validation).toEqual({ status: "rejected", date: "2026-11-18", time: "09:42:31" });
  });

  it("subtracts the waived ICMS only when the total does", () => {
    const waived = textOf("br-nfe-proc.xml").replace("<vICMSDeson>0.00</vICMSDeson>", "<vICMSDeson>50.00</vICMSDeson>");
    const subtracted = invoiceIn(readOne(waived.replace("<vNF>6125.50</vNF>", "<vNF>6075.50</vNF>")));
    expect(subtracted.totals.slice(0, 6)).toEqual([
      { kind: "subtotal", amount: 5800 },
      { kind: "discount", amount: 185 },
      { kind: "discount", name: "ICMS desonerado", amount: 50 },
      { kind: "freight", amount: 150 },
      { kind: "tax", name: "IPI", rate: 10, amount: 360.5 },
      { kind: "total", amount: 6075.5 },
    ]);
    expect(subtracted.summary).toMatchObject({ discount: 235, total: 6075.5 });
    const informed = invoiceIn(readOne(waived));
    expect(informed.totals.filter((row) => row.name === "ICMS desonerado")).toEqual([
      { kind: "tax", name: "ICMS desonerado", amount: 50, after: true },
    ]);
    expect(informed.summary).toMatchObject({ discount: 185, total: 6125.5 });
  });

  it("lists federal withholdings after the total", () => {
    const withheld = textOf("br-nfe-proc.xml").replace(
      "</ICMSTot>",
      "</ICMSTot><retTrib><vRetPIS>6.50</vRetPIS><vRetCOFINS>30.00</vRetCOFINS><vIRRF>15.00</vIRRF></retTrib>",
    );
    const invoice = invoiceIn(readOne(withheld));
    expect(invoice.totals.slice(-3)).toEqual([
      { kind: "withholding", name: "PIS", amount: 6.5, after: true },
      { kind: "withholding", name: "COFINS", amount: 30, after: true },
      { kind: "withholding", name: "IRRF", amount: 15, after: true },
    ]);
    expect(invoice.summary.withheld).toBe(51.5);
  });

  it("says when an NF-e uses a layout older than 4.00", () => {
    const old = textOf("br-nfe-devolucao.xml").replace(/(<infNFe Id="NFe\d{44}") versao="4.00"/, '$1 versao="3.10"');
    expect(old).not.toBe(textOf("br-nfe-devolucao.xml"));
    expect(readOne(old)).toEqual({ kind: "problem", problem: "old" });
  });
});

describe("Chile (SII, DTE)", () => {
  it("reads every document inside an EnvioDTE saved in ISO-8859-1", () => {
    const entries = readInvoiceFile("cl-envio-dte.xml", bytesOf("cl-envio-dte.xml"));
    expect(entries.map((entry) => entry.name)).toEqual(["cl-envio-dte.xml", "cl-envio-dte.xml"]);
    const [invoice, exempt] = entries.map((entry) => invoiceIn(entry.result));
    expect(invoice).toMatchObject({
      country: "CL",
      type: "invoice",
      typeCode: "33",
      typeName: "Factura Electrónica",
      number: "1043",
      issued: "2026-11-18",
      due: "2026-12-18",
      currency: "CLP",
      seller: {
        name: "DISTRIBUIDORA LOS ALERCES SPA",
        taxId: { scheme: "RUT", value: "76482915-8" },
        activity: "DISTRIBUCIÓN DE BEBIDAS Y ABARROTES",
        address: "CAMINO LO BOZA 8650, BODEGA 12, PUDAHUEL, SANTIAGO",
      },
      buyer: {
        name: "MINIMARKET LA ESQUINA LIMITADA",
        taxId: { scheme: "RUT", value: "77519304-2" },
        activity: "MINIMARKET",
        address: "AV. PEDRO DE VALDIVIA 1820, ÑUÑOA, SANTIAGO",
      },
      terms: { form: "credit", installments: [] },
      references: [{ kind: "order", id: "OC-55120" }],
      ids: {},
    });
    expect(invoice.reason).toBeUndefined();
    expect(invoice.lines[1]).toEqual({
      code: "AGU-1500",
      description: "AGUA MINERAL SIN GAS 1,5 L",
      quantity: 24,
      unit: { name: "UN" },
      unitPrice: 610,
      discount: 732,
      amount: 13908,
    });
    expect(invoice.lines[2].description).toBe("GALLETAS DE AVENA 200 G\nCAJA DE 30 UNIDADES");
    expect(invoice.totals).toEqual([
      { kind: "taxable", amount: 65568 },
      { kind: "tax", name: "IVA", rate: 19, amount: 12458 },
      { kind: "tax", name: "Impuesto Art. 42 letra a) bebidas analcohólicas", rate: 10, amount: 2496 },
      { kind: "total", amount: 80522 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 65568, taxes: 14954, total: 80522 });
    expect(exempt).toMatchObject({
      typeCode: "34",
      typeName: "Factura No Afecta o Exenta Electrónica",
      number: "287",
      terms: { form: "cash" },
      lines: [{ description: "ARRIENDO DE ESPACIO EN BODEGA\nNOVIEMBRE 2026", quantity: 1, unitPrice: 45000, amount: 45000 }],
    });
    expect(exempt.totals).toEqual([
      { kind: "exempt", name: "IVA", amount: 45000 },
      { kind: "total", amount: 45000 },
    ]);
  });

  it("reads a bare credit note with its reason and the invoice it corrects", () => {
    expect(invoiceOf("cl-nota-credito.xml")).toMatchObject({
      type: "credit",
      typeCode: "61",
      typeName: "Nota de Crédito Electrónica",
      number: "164",
      reason: { code: "3", name: "Corrige montos", text: "DEVOLUCIÓN DE 12 LATAS DAÑADAS" },
      references: [{ kind: "modifies", id: "1043", date: "2026-11-18", type: { code: "33", name: "Factura Electrónica" } }],
      summary: { subtotal: 6240, taxes: 1810, total: 8050 },
    });
  });

  it("reads a boleta without a rate in the file", () => {
    const invoice = invoiceOf("cl-boleta.xml");
    expect(invoice).toMatchObject({
      type: "receipt",
      typeCode: "39",
      typeName: "Boleta Electrónica",
      number: "58231",
      seller: { name: "CAFETERÍA EL MOLINO SPA", activity: "CAFETERÍA", address: "MERCED 840, SANTIAGO" },
      buyer: { taxId: { scheme: "RUT", value: "66666666-6" } },
    });
    expect(invoice.lines.map((line) => [line.description, line.quantity, line.unitPrice, line.amount])).toEqual([
      ["CAFÉ AMERICANO GRANDE", 2, 2800, 5600],
      ["MEDIALUNA", 3, 1200, 3600],
      ["SÁNDWICH DE JAMÓN Y QUESO", 1, 3200, 3200],
    ]);
    expect(invoice.totals).toEqual([
      { kind: "taxable", amount: 10420 },
      { kind: "tax", name: "IVA", amount: 1980 },
      { kind: "total", amount: 12400 },
    ]);
  });

  it("flags certification documents", () => {
    const envio = latin1Of("cl-envio-dte.xml").replace("<NroResol>99</NroResol>", "<NroResol>0</NroResol>");
    expect(readInvoiceXml(envio).map((result) => invoiceIn(result).ids.testing)).toEqual([true, true]);
    const note = latin1Of("cl-nota-credito.xml").replace(
      "<Referencia>",
      "<Referencia><NroLinRef>1</NroLinRef><TpoDocRef>SET</TpoDocRef><FolioRef>0</FolioRef><FchRef>2026-11-23</FchRef><RazonRef>CASO 4102938-3</RazonRef></Referencia><Referencia>",
    );
    const flagged = invoiceIn(readOne(note));
    expect(flagged.ids.testing).toBe(true);
    expect(flagged.references).toHaveLength(1);
    expect(flagged.reason).toMatchObject({ code: "3" });
  });

  it("places withholdings before the total only when the total subtracts them", () => {
    const purchase = latin1Of("cl-nota-credito.xml")
      .replace("<TipoDTE>61</TipoDTE>", "<TipoDTE>46</TipoDTE>")
      .replace("</ImptoReten>", "</ImptoReten><ImptoReten><TipoImp>15</TipoImp><TasaImp>19</TasaImp><MontoImp>1186</MontoImp></ImptoReten>");
    const subtracted = invoiceIn(readOne(purchase.replace("<MntTotal>8050</MntTotal>", "<MntTotal>6864</MntTotal>")));
    expect(subtracted).toMatchObject({ type: "invoice", typeName: "Factura de Compra Electrónica" });
    expect(subtracted.reason).toBeUndefined();
    expect(subtracted.references).toEqual([
      { kind: "document", id: "1043", date: "2026-11-18", type: { code: "33", name: "Factura Electrónica" } },
    ]);
    expect(subtracted.totals.slice(-2)).toEqual([
      { kind: "withholding", name: "IVA", rate: 19, amount: 1186 },
      { kind: "total", amount: 6864 },
    ]);
    expect(subtracted.summary).toMatchObject({ taxes: 1810, withheld: 1186, total: 6864 });
    const informed = invoiceIn(readOne(purchase));
    expect(informed.totals.slice(-2)).toEqual([
      { kind: "total", amount: 8050 },
      { kind: "withholding", name: "IVA", rate: 19, amount: 1186, after: true },
    ]);
  });

  it("reads the currency of an export invoice", () => {
    const exported = latin1Of("cl-nota-credito.xml")
      .replace('<Documento ID="F164T61">', '<Exportaciones ID="F164T110">')
      .replace("</Documento>", "</Exportaciones>")
      .replace("<TipoDTE>61</TipoDTE>", "<TipoDTE>110</TipoDTE>")
      .replace(/<Totales>[\s\S]*?<\/Totales>/, "<Totales><TpoMoneda>DOLAR USA</TpoMoneda><MntExe>520</MntExe><MntTotal>520</MntTotal></Totales>");
    expect(invoiceIn(readOne(exported))).toMatchObject({
      type: "export",
      currency: "USD",
      totals: [
        { kind: "export", amount: 520 },
        { kind: "total", amount: 520 },
      ],
    });
  });
});

describe("flatTed", () => {
  it("writes the TED without the blanks between tags, the namespace or a prefix, and escapes text as the SII asks", () => {
    const ted = parseXml(`<sii:TED xmlns:sii="http://www.sii.cl/SiiDte" version="1.0">
  <sii:DD>
    <sii:RE>76482915-8</sii:RE>
    <sii:RSR>Empresas A&amp;B "Uno" Limitada</sii:RSR>
    <sii:IT1>CAFÉ  CON  LECHE &lt;1 L&gt;</sii:IT1>
  </sii:DD>
  <sii:FRMT algoritmo="SHA1withRSA">GbmD/+==</sii:FRMT>
</sii:TED>`);
    expect(flatTed(ted)).toBe(
      '<TED version="1.0"><DD><RE>76482915-8</RE><RSR>Empresas A&amp;B &quot;Uno&quot; Limitada</RSR><IT1>CAFÉ  CON  LECHE &lt;1 L&gt;</IT1></DD><FRMT algoritmo="SHA1withRSA">GbmD/+==</FRMT></TED>',
    );
  });

  it("keeps the TED of a sample as it is in the file", () => {
    const { ted } = invoiceOf("cl-nota-credito.xml").ids;
    expect(ted).toMatch(/^<TED version="1\.0"><DD><RE>76482915-8<\/RE><TD>61<\/TD><F>164<\/F>.*<\/FRMT><\/TED>$/);
    expect(ted).not.toMatch(/>\s+</);
    expect(latin1Of("cl-nota-credito.xml").replace(/>\s+</g, "><")).toContain(ted);
  });
});

describe("Ecuador (SRI)", () => {
  it("opens the SRI authorization and reads the factura inside it", () => {
    const invoice = invoiceOf("ec-autorizacion-factura.xml");
    expect(invoice).toMatchObject({
      country: "EC",
      type: "invoice",
      typeCode: "01",
      number: "001-002-000007315",
      issued: "2026-11-18",
      currency: "USD",
      seller: {
        name: "IMPORTADORA PACIFICO VERDE S.A.",
        tradeName: "PACIFICO VERDE",
        taxId: { scheme: "RUC", value: "0991873643001" },
        address: "AV. 9 DE OCTUBRE 1120 Y AV. QUITO, GUAYAQUIL",
      },
      buyer: {
        name: "SERVICIOS ANDINOS DEL NORTE CIA. LTDA.",
        taxId: { scheme: "RUC", value: "1792648157001" },
        address: "AV. AMAZONAS N34-120 Y AV. ATAHUALPA, QUITO",
      },
      terms: { means: { code: "20", name: "Otros con utilización del sistema financiero" }, conditions: "30 dias", installments: [] },
      references: [{ kind: "despatch", id: "001-002-000001289" }],
      notes: ["Vendedor: PATRICIA MORA", "Orden de compra: OC-2026-418"],
      ids: {
        accessKey: "1811202601099187364300120010020000073154821037510",
        validation: { status: "validated", date: "2026-11-18", time: "10:32:15" },
      },
    });
    expect(invoice.typeName).toBeUndefined();
    expect(invoice.ids.authorization).toBeUndefined();
    expect(invoice.ids.testing).toBeUndefined();
    expect(invoice.lines[0]).toEqual({
      code: "FLT-220",
      description: "FILTRO DE AGUA INDUSTRIAL 220 L/H",
      quantity: 4,
      unit: {},
      unitPrice: 285,
      discount: 60,
      amount: 1080,
    });
    expect(invoice.totals).toEqual([
      { kind: "taxable", rate: 15, amount: 1080 },
      { kind: "taxable", rate: 0, amount: 160 },
      { kind: "discount", amount: 60 },
      { kind: "tax", name: "IVA", rate: 15, amount: 162 },
      { kind: "total", amount: 1402 },
    ]);
    expect(invoice.summary).toEqual({ subtotal: 1240, discount: 60, taxes: 162, total: 1402 });
  });

  it("reads a bare credit note with its reason and the factura it changes", () => {
    const invoice = invoiceOf("ec-nota-credito.xml");
    expect(invoice).toMatchObject({
      type: "credit",
      typeCode: "04",
      number: "001-002-000000214",
      issued: "2026-11-24",
      reason: { text: "DEVOLUCIÓN DE UN FILTRO CON FUGA" },
      references: [{ kind: "modifies", id: "001-002-000007315", date: "2026-11-18", type: { code: "01", name: "Factura" } }],
      ids: { accessKey: "2411202604099187364300120010020000002149031628411" },
    });
    expect(invoice.ids.validation).toBeUndefined();
    expect(invoice.totals).toEqual([
      { kind: "taxable", rate: 15, amount: 270 },
      { kind: "tax", name: "IVA", rate: 15, amount: 40.5 },
      { kind: "total", amount: 310.5 },
    ]);
  });

  it("reads a debit note from the web service answer and flags the test environment", () => {
    const invoice = invoiceOf("ec-nota-debito.xml");
    expect(invoice).toMatchObject({
      type: "debit",
      typeCode: "05",
      number: "001-002-000000058",
      buyer: { name: "MARÍA FERNANDA TORRES VEGA", taxId: { scheme: "Cédula", value: "1718293648" } },
      lines: [{ description: "INTERÉS POR MORA EN EL PAGO", amount: 25 }],
      terms: { means: { code: "01", name: "Sin utilización del sistema financiero" } },
      references: [{ kind: "modifies", id: "001-002-000007290", date: "2026-11-05", type: { code: "01", name: "Factura" } }],
      summary: { subtotal: 25, taxes: 3.75, total: 28.75 },
      ids: { validation: { status: "validated", date: "2026-11-26", time: "15:04:51" }, testing: true },
    });
    expect(invoice.reason).toBeUndefined();
  });

  it("marks a comprobante the SRI did not authorize", () => {
    const rejected = textOf("ec-autorizacion-factura.xml").replace("<estado>AUTORIZADO</estado>", "<estado>NO AUTORIZADO</estado>");
    expect(invoiceIn(readOne(rejected)).ids.validation).toEqual({ status: "rejected", date: "2026-11-18", time: "10:32:15" });
  });

  it("keeps rejecting document type definitions inside the authorization", () => {
    const unsafe = textOf("ec-autorizacion-factura.xml").replace(
      '<![CDATA[<?xml version="1.0" encoding="UTF-8"?>',
      '<![CDATA[<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE factura [<!ENTITY a "a">]>',
    );
    expect(unsafe).toContain("<!DOCTYPE factura");
    expect(readOne(unsafe)).toEqual({ kind: "problem", problem: "broken" });
  });
});

describe("readInvoiceFile", () => {
  it("reads every invoice inside a ZIP", () => {
    const zip = zipSync({
      "peru/pe-factura.xml": bytesOf("pe-factura.xml"),
      "peru/R-pe-factura.xml": bytesOf("pe-cdr.xml"),
      "mx-ingreso-40.xml": bytesOf("mx-ingreso-40.xml"),
      "chile/cl-envio-dte.xml": bytesOf("cl-envio-dte.xml"),
      "factura.pdf": strToU8("%PDF-1.7"),
    });
    const entries = readInvoiceFile("noviembre.zip", zip);
    expect(entries.map((entry) => [entry.name, entry.container, entry.result.kind])).toEqual([
      ["pe-factura.xml", "noviembre.zip", "invoice"],
      ["R-pe-factura.xml", "noviembre.zip", "receipt"],
      ["mx-ingreso-40.xml", "noviembre.zip", "invoice"],
      ["cl-envio-dte.xml", "noviembre.zip", "invoice"],
      ["cl-envio-dte.xml", "noviembre.zip", "invoice"],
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
    [
      "an NF-e cancellation event",
      '<procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><evento versao="1.00"><infEvento><tpEvento>110111</tpEvento></infEvento></evento></procEventoNFe>',
    ],
    ["an SII answer", '<RespuestaDTE xmlns="http://www.sii.cl/SiiDte" version="1.0"><Resultado ID="Resp"/></RespuestaDTE>'],
    ["an empty EnvioDTE", '<EnvioDTE xmlns="http://www.sii.cl/SiiDte" version="1.0"><SetDTE ID="SetDoc"/></EnvioDTE>'],
    [
      "an SRI withholding receipt",
      '<comprobanteRetencion id="comprobante" version="2.0.0"><infoTributaria><ambiente>2</ambiente><codDoc>07</codDoc><estab>001</estab><ptoEmi>002</ptoEmi><secuencial>000000031</secuencial></infoTributaria></comprobanteRetencion>',
    ],
  ])("does not mistake %s for an invoice", (_, xml) => {
    expect(readOne(xml)).toEqual({ kind: "problem", problem: "unknown" });
  });

  it("reports damaged files and document type definitions as unreadable", () => {
    const whole = textOf("mx-ingreso-40.xml");
    expect(readOne(whole.slice(0, whole.length / 2))).toEqual({ kind: "problem", problem: "broken" });
    expect(readOne(`<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "a">]><r>&a;</r>`)).toEqual({
      kind: "problem",
      problem: "broken",
    });
    expect(readOne("")).toEqual({ kind: "problem", problem: "broken" });
  });

  it("forgives blank lines before the XML declaration", () => {
    expect(invoiceIn(readOne(`\r\n  ${textOf("mx-egreso-40.xml")}`)).number).toBe("NC-214");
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
      "br-nfe-proc.xml",
      "br-nfe-devolucao.xml",
      "br-nfce.xml",
      "cl-nota-credito.xml",
      "cl-boleta.xml",
      "ec-autorizacion-factura.xml",
      "ec-nota-credito.xml",
      "ec-nota-debito.xml",
    ]
      .map(invoiceOf)
      .concat(readInvoiceFile("cl-envio-dte.xml", bytesOf("cl-envio-dte.xml")).map((entry) => invoiceIn(entry.result)))
      .map(invoiceKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(invoiceKey(invoiceOf("co-contenedor.xml"))).toBe(invoiceKey(invoiceOf("co-factura.xml")));
  });

  it("matches an NF-e and an SRI comprobante with and without the authority's answer", () => {
    expect(invoiceKey(invoiceIn(readOne(bareNfe())))).toBe(invoiceKey(invoiceOf("br-nfe-proc.xml")));
    expect(invoiceKey(invoiceIn(readOne(bareSri())))).toBe(invoiceKey(invoiceOf("ec-autorizacion-factura.xml")));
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

  it("prefers the NF-e and the SRI comprobante that carry the authorization", () => {
    const nfe = { id: "a", invoice: invoiceIn(readOne(bareNfe())) };
    const sri = { id: "b", invoice: invoiceIn(readOne(bareSri())) };
    const authorizedNfe = { id: "c", invoice: invoiceOf("br-nfe-proc.xml") };
    const authorizedSri = { id: "d", invoice: invoiceOf("ec-autorizacion-factura.xml") };
    expect(nfe.invoice.ids.validation).toBeUndefined();
    expect(sri.invoice.ids.validation).toBeUndefined();
    expect([...repeatedInvoices([nfe, sri, authorizedNfe, authorizedSri])].sort()).toEqual(["a", "b"]);
  });
});
