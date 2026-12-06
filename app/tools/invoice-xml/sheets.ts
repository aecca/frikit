import type { Lang } from "~/lib/paths";
import { excelDate, unitName, vocabulary } from "./labels";
import type { Invoice } from "./model";
import { documentName } from "./view";
import type { Sheet } from "~/lib/xlsx";

export type SheetSource = { file: string; invoice: Invoice };

export function invoiceSheets(sources: SheetSource[], lang: Lang): Sheet[] {
  const vocab = vocabulary[lang];
  const columns = vocab.columns;
  return [
    {
      name: vocab.sheets.documents,
      columns: [
        { header: columns.file, kind: "text", width: 30 },
        { header: columns.country, kind: "text", width: 11 },
        { header: columns.type, kind: "text", width: 20 },
        { header: columns.number, kind: "text", width: 16 },
        { header: columns.issued, kind: "date", width: 13 },
        { header: columns.due, kind: "date", width: 13 },
        { header: columns.seller, kind: "text", width: 36 },
        { header: columns.sellerId, kind: "text", width: 16 },
        { header: columns.buyer, kind: "text", width: 36 },
        { header: columns.buyerId, kind: "text", width: 16 },
        { header: columns.currency, kind: "text", width: 9 },
        { header: columns.subtotal, kind: "money", width: 14 },
        { header: columns.discount, kind: "money", width: 13 },
        { header: columns.taxes, kind: "money", width: 13 },
        { header: columns.withheld, kind: "money", width: 13 },
        { header: columns.total, kind: "money", width: 14 },
        { header: columns.uniqueId, kind: "text", width: 40 },
      ],
      rows: sources.map(({ file, invoice }) => {
        const payment = invoice.type === "payment";
        return [
          file,
          vocab.countries[invoice.country],
          documentName(invoice, lang),
          invoice.number,
          excelDate(invoice.issued),
          excelDate(invoice.due),
          invoice.seller.name,
          invoice.seller.taxId?.value,
          invoice.buyer.name,
          invoice.buyer.taxId?.value,
          invoice.currency,
          payment ? undefined : invoice.summary.subtotal,
          payment ? undefined : invoice.summary.discount,
          payment ? undefined : invoice.summary.taxes,
          payment ? undefined : invoice.summary.withheld,
          payment ? invoice.paidTotal : invoice.summary.total,
          invoice.ids.uuid?.value,
        ];
      }),
    },
    {
      name: vocab.sheets.lines,
      columns: [
        { header: columns.file, kind: "text", width: 30 },
        { header: columns.type, kind: "text", width: 20 },
        { header: columns.number, kind: "text", width: 16 },
        { header: columns.seller, kind: "text", width: 36 },
        { header: columns.code, kind: "text", width: 14 },
        { header: columns.description, kind: "text", width: 50 },
        { header: columns.quantity, kind: "number", width: 11 },
        { header: columns.unit, kind: "text", width: 14 },
        { header: columns.unitPrice, kind: "money", width: 14 },
        { header: columns.lineDiscount, kind: "money", width: 12 },
        { header: columns.amount, kind: "money", width: 14 },
        { header: columns.currency, kind: "text", width: 9 },
      ],
      rows: sources.flatMap(({ file, invoice }) =>
        invoice.lines.map((line) => [
          file,
          documentName(invoice, lang),
          invoice.number,
          invoice.seller.name,
          line.code,
          line.description,
          line.quantity,
          unitName(line.unit, lang),
          line.unitPrice,
          line.discount,
          line.amount,
          invoice.currency,
        ]),
      ),
    },
  ];
}
