import { describe, expect, it } from "vitest";
import { buildInvoicePdf, computeTotals, formatMoney, lineTotal } from "./logic";

describe("invoice-generator logic", () => {
  it("computes line totals, subtotal, tax, and grand total accurately", () => {
    const items = [
      { quantity: 2, unitPrice: 150.5 },
      { quantity: 1, unitPrice: 99 },
    ];
    expect(lineTotal(items[0])).toBe(301);
    expect(computeTotals(items, 18)).toEqual({
      subtotal: 400,
      tax: 72,
      total: 472,
    });
  });

  it("formats currencies cleanly across locales", () => {
    expect(formatMoney(1250.5, "PEN", "es-PE")).toContain("S/");
    expect(formatMoney(1250, "CLP", "es-CL")).toContain("$");
    expect(formatMoney(49.9, "BRL", "pt-BR")).toContain("R$");
  });

  it("generates a valid PDF document with pdf-lib", async () => {
    const bytes = await buildInvoicePdf(
      {
        kind: "quote",
        number: "COT-001",
        issueDate: "2026-12-06",
        dueDate: "2026-12-20",
        currency: "PEN",
        taxRate: 18,
        issuerName: "Estudio Norte SAC",
        issuerTaxId: "RUC 20601234567",
        issuerContact: "hola@estudionorte.pe",
        clientName: "Cliente Demo",
        clientTaxId: "RUC 20100047218",
        clientContact: "compras@cliente.pe",
        notes: "Validez de 15 días.",
        accentColor: "#1d4ed8",
        items: [{ id: "1", description: "Diseño web corporativo", quantity: 1, unitPrice: 1200 }],
      },
      {
        kindTitle: "Cotización",
        from: "Emisor",
        to: "Cliente",
        issueDate: "Fecha",
        dueDate: "Vencimiento",
        description: "Concepto",
        qty: "Cant.",
        unitPrice: "Precio",
        amount: "Importe",
        subtotal: "Subtotal",
        tax: "IGV",
        total: "Total",
        notes: "Notas",
        locale: "es-PE",
      },
    );
    expect(bytes.byteLength).toBeGreaterThan(800);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
