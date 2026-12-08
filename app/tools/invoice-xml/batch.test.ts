import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { batchSummary, listShape, matchReceipts, otherParty, ownTaxId } from "./batch";
import { readInvoiceFile } from "./logic";
import type { Invoice, Receipt } from "./model";

const folder = new URL("./samples/", import.meta.url);

function resultOf(name: string) {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(name, folder))));
  return entry.result;
}

function invoiceOf(name: string): Invoice {
  const result = resultOf(name);
  if (result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return result.invoice;
}

function receiptOf(name: string): Receipt {
  const result = resultOf(name);
  if (result.kind !== "receipt") throw new Error(`${name} did not read as a receipt`);
  return result.receipt;
}

function renumbered(invoice: Invoice, number: string, seller = invoice.seller.taxId?.value): Invoice {
  return { ...invoice, number, seller: { ...invoice.seller, taxId: seller ? { ...invoice.seller.taxId, value: seller } : undefined } };
}

describe("matchReceipts", () => {
  it("joins SUNAT's CDR to the invoice it answers", () => {
    const invoice = invoiceOf("pe-factura.xml");
    const receipt = receiptOf("pe-cdr.xml");
    const { byInvoice, attached } = matchReceipts(
      [
        { id: "a", invoice },
        { id: "b", invoice: renumbered(invoice, "F001-00000483") },
      ],
      [{ id: "r", receipt }],
    );
    expect(byInvoice.get("a")).toBe(receipt);
    expect(byInvoice.has("b")).toBe(false);
    expect([...attached]).toEqual(["r"]);
  });

  it("leaves the CDR alone when another company issued that number or two invoices share it", () => {
    const invoice = invoiceOf("pe-factura.xml");
    const receipt = receiptOf("pe-cdr.xml");
    const other = matchReceipts([{ id: "a", invoice: renumbered(invoice, "F001-00000482", "20111111111") }], [{ id: "r", receipt }]);
    expect(other.attached.size).toBe(0);
    const twice = matchReceipts(
      [
        { id: "a", invoice },
        { id: "b", invoice: { ...invoice } },
      ],
      [{ id: "r", receipt }],
    );
    expect(twice.attached.size).toBe(0);
  });

  it("keeps the latest answer when SUNAT answered the same invoice twice", () => {
    const invoice = invoiceOf("pe-factura.xml");
    const accepted = receiptOf("pe-cdr.xml");
    const rejected: Receipt = { ...accepted, status: "rejected", code: "2335", date: "2026-11-17" };
    const { byInvoice, attached } = matchReceipts(
      [{ id: "a", invoice }],
      [
        { id: "late", receipt: accepted },
        { id: "early", receipt: rejected },
      ],
    );
    expect(byInvoice.get("a")?.status).toBe("accepted");
    expect(attached.size).toBe(2);
  });

  it("joins DIAN's answer to its invoice by CUFE", () => {
    const invoice = invoiceOf("co-contenedor.xml");
    const receipt = receiptOf("co-respuesta.xml");
    expect(receipt.uuid?.toLowerCase()).toBe(invoice.ids.uuid?.value.toLowerCase());
    const { byInvoice } = matchReceipts([{ id: "co", invoice: renumbered(invoice, "otro") }], [{ id: "r", receipt }]);
    expect(byInvoice.get("co")).toBe(receipt);
  });
});

describe("batchSummary", () => {
  it("adds up each kind of document and currency and spans their dates", () => {
    const factura = invoiceOf("pe-factura.xml");
    const boleta = invoiceOf("pe-boleta.xml");
    const credit = invoiceOf("pe-nota-credito.xml");
    const dollars: Invoice = { ...factura, currency: "USD", issued: "2026-11-02" };
    const summary = batchSummary([credit, factura, boleta, renumbered(factura, "F001-00000483"), dollars]);
    expect(summary.from).toBe("2026-11-02");
    expect(summary.to).toBe("2026-11-29");
    expect(summary.groups.map((group) => [group.invoice.type, group.invoice.currency, group.count, group.total])).toEqual([
      ["invoice", "PEN", 2, 5475.2],
      ["invoice", "USD", 1, 2737.6],
      ["receipt", "PEN", 1, 25.9],
      ["credit", "PEN", 1, 1345.2],
    ]);
    expect(summary.groups[0]).toMatchObject({ subtotal: 4640, taxes: 835.2 });
  });

  it("keeps each official document name of Brazil and Chile in its own group", () => {
    const [factura, exempt] = readInvoiceFile("cl-envio-dte.xml", new Uint8Array(readFileSync(new URL("cl-envio-dte.xml", folder)))).map(({ result }) => {
      if (result.kind !== "invoice") throw new Error("cl-envio-dte.xml did not read as invoices");
      return result.invoice;
    });
    const summary = batchSummary([
      invoiceOf("ec-nota-credito.xml"),
      factura,
      invoiceOf("br-nfce.xml"),
      exempt,
      invoiceOf("cl-nota-credito.xml"),
      invoiceOf("br-nfe-devolucao.xml"),
      invoiceOf("ec-autorizacion-factura.xml"),
      renumbered(factura, "1044"),
      invoiceOf("br-nfe-proc.xml"),
    ]);
    expect(summary.from).toBe("2026-11-18");
    expect(summary.to).toBe("2026-11-25");
    expect(summary.groups.map(({ invoice, count, subtotal, taxes, total }) => [invoice.typeName ?? invoice.type, invoice.currency, count, subtotal, taxes, total])).toEqual([
      ["NF-e", "BRL", 1, 5800, 360.5, 6125.5],
      ["Factura Electrónica", "CLP", 2, 131136, 29908, 161044],
      ["Factura No Afecta o Exenta Electrónica", "CLP", 1, 45000, undefined, 45000],
      ["invoice", "USD", 1, 1240, 162, 1402],
      ["NFC-e", "BRL", 1, 62.98, undefined, 61.88],
      ["NF-e de devolução", "BRL", 1, 370, 36.05, 387.55],
      ["Nota de Crédito Electrónica", "CLP", 1, 6240, 1810, 8050],
      ["credit", "USD", 1, 270, 40.5, 310.5],
    ]);
  });

  it("counts what a payment receipt collected and leaves its base empty", () => {
    const payment = invoiceOf("mx-pago-40.xml");
    const [group] = batchSummary([payment, payment]).groups;
    expect(group).toMatchObject({ count: 2, total: 16240 });
    expect(group.subtotal).toBeUndefined();
    expect(group.taxes).toBeUndefined();
  });
});

describe("ownTaxId and otherParty", () => {
  const factura = invoiceOf("pe-factura.xml");
  const bought = (seller: string) => renumbered(factura, "F001-1", seller);
  const sold = (buyer: string) => ({ ...factura, buyer: { ...factura.buyer, name: `CLIENTE ${buyer}`, taxId: { value: buyer } } });

  it("finds the company whose month this is and names the other side of each document", () => {
    const sales = [sold("20100000001"), sold("20100000002"), sold("20100000001")];
    expect(ownTaxId(sales)).toBe("20987654326");
    expect(otherParty(sales[1], ownTaxId(sales)).name).toBe("CLIENTE 20100000002");

    const purchases = [bought("20111111111"), bought("20222222222"), bought("20333333333")];
    expect(ownTaxId(purchases)).toBe("20991234561");
    expect(otherParty(purchases[0], ownTaxId(purchases)).taxId?.value).toBe("20111111111");

    const mixed = [...sales, bought("20111111111")];
    const own = ownTaxId(mixed);
    expect(otherParty(mixed[3], own).taxId?.value).toBe("20111111111");
    expect(otherParty(mixed[0], own).name).toBe("CLIENTE 20100000001");
  });

  it("names the issuer when no company stands out", () => {
    expect(ownTaxId([factura])).toBeUndefined();
    const strangers = [bought("20111111111"), { ...bought("20222222222"), buyer: { name: "OTRO", taxId: { value: "20444444444" } } }];
    expect(ownTaxId(strangers)).toBeUndefined();
    expect(otherParty(strangers[0], undefined)).toBe(strangers[0].seller);
  });
});

describe("listShape", () => {
  const factura = invoiceOf("pe-factura.xml");
  const bought = (seller: string) => renumbered(factura, "F001-1", seller);
  const sold = (buyer: string, scheme = "RUC") => ({ ...factura, buyer: { ...factura.buyer, name: `CLIENTE ${buyer}`, taxId: { scheme, value: buyer } } });
  const listed = (invoices: Invoice[]) => invoices.map((invoice) => ({ invoice }));
  const sales = [sold("20100000001"), sold("20100000002"), sold("20100000001")];

  it("shows the customer of a sale, the issuer of a purchase and says both when they mix", () => {
    expect(listShape(listed(sales), ownTaxId(sales))).toEqual({ side: "buyer", scheme: "RUC", authority: undefined, answers: false });
    const purchases = [bought("20111111111"), bought("20222222222"), bought("20333333333")];
    expect(listShape(listed(purchases), ownTaxId(purchases)).side).toBe("seller");
    const mixed = [...sales, bought("20111111111")];
    expect(listShape(listed(mixed), ownTaxId(mixed)).side).toBe("both");
  });

  it("names the ID column only when every document uses the same kind of ID", () => {
    const people = [...sales, sold("45678912", "DNI")];
    expect(listShape(listed(people), ownTaxId(people)).scheme).toBeUndefined();
  });

  it("names who answered only when one authority answered all of them", () => {
    const own = ownTaxId(sales);
    const cdr = receiptOf("pe-cdr.xml");
    expect(listShape([{ invoice: sales[0], receipt: cdr }, { invoice: sales[1] }], own)).toMatchObject({ authority: "SUNAT", answers: true });
    const both = [{ invoice: sales[0], receipt: cdr }, { invoice: sales[1], receipt: receiptOf("co-respuesta.xml") }];
    expect(listShape(both, own)).toMatchObject({ authority: undefined, answers: true });
  });
});
