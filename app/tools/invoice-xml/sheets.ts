import type { Lang } from "~/lib/paths";
import type { Cell, Column, Sheet } from "~/lib/xlsx";
import { codeName, excelDate, unitName, vocabulary } from "./labels";
import type { Invoice, Receipt, TotalKind } from "./model";
import { type SatAnswer, satSummary } from "./sat";
import { inSoles, type SbsRate } from "./sbs";
import { documentName, totalLabel } from "./view";

export type SheetSource = { file: string; invoice: Invoice; receipt?: Receipt; sbs?: SbsRate; sat?: SatAnswer };

type DocumentColumn = Column & { value: (source: SheetSource) => Cell; optional?: boolean };

const breakdownKinds: TotalKind[] = [
  "services",
  "freight",
  "insurance",
  "charge",
  "taxable",
  "exonerated",
  "unaffected",
  "export",
  "free",
  "exempt",
  "tax",
  "included",
  "withholding",
  "perception",
  "prepaid",
  "rounding",
  "tip",
];

function breakdownColumns(sources: SheetSource[], lang: Lang, locale: string): DocumentColumn[] {
  const vocab = vocabulary[lang];
  const found = new Map<string, number>();
  const amounts = new Map<SheetSource, Map<string, number>>();
  for (const source of sources) {
    const byLabel = new Map<string, number>();
    amounts.set(source, byLabel);
    if (source.invoice.type === "payment") continue;
    for (const row of source.invoice.totals) {
      const order = breakdownKinds.indexOf(row.kind);
      if (order < 0) continue;
      const label = totalLabel(row, vocab, locale);
      if (!found.has(label)) found.set(label, order);
      byLabel.set(label, Number(((byLabel.get(label) ?? 0) + row.amount).toFixed(6)));
    }
  }
  return [...found]
    .sort(([, a], [, b]) => a - b)
    .map(([label]) => ({
      header: label,
      kind: "money",
      width: Math.max(13, Math.min(24, label.length + 2)),
      value: (source) => amounts.get(source)?.get(label),
    }));
}

function relatedOf(invoice: Invoice) {
  const ids = invoice.references.flatMap((reference) => {
    if (reference.kind === "modifies") return [reference.id ?? reference.uuid].filter((id): id is string => Boolean(id));
    if (reference.kind === "related") return [reference.uuid];
    return [];
  });
  return ids.length > 0 ? ids.join(", ") : undefined;
}

function documentColumns(sources: SheetSource[], lang: Lang, locale: string): DocumentColumn[] {
  const vocab = vocabulary[lang];
  const columns = vocab.columns;
  const countries = new Set(sources.map(({ invoice }) => invoice.country));
  const [country] = countries;
  const all: DocumentColumn[] = [
    { header: columns.file, kind: "text", width: 30, value: ({ file }) => file },
    { header: columns.country, kind: "text", width: 11, value: ({ invoice }) => vocab.countries[invoice.country] },
    { header: columns.type, kind: "text", width: 20, value: ({ invoice }) => documentName(invoice, lang) },
    { header: columns.number, kind: "text", width: 16, value: ({ invoice }) => invoice.number },
    { header: columns.issued, kind: "date", width: 13, value: ({ invoice }) => excelDate(invoice.issued) },
    { header: columns.due, kind: "date", width: 13, value: ({ invoice }) => excelDate(invoice.due) },
    { header: columns.seller, kind: "text", width: 36, value: ({ invoice }) => invoice.seller.name },
    { header: columns.sellerId, kind: "text", width: 16, value: ({ invoice }) => invoice.seller.taxId?.value },
    { header: columns.buyer, kind: "text", width: 36, value: ({ invoice }) => invoice.buyer.name },
    { header: columns.buyerId, kind: "text", width: 16, value: ({ invoice }) => invoice.buyer.taxId?.value },
    { header: columns.currency, kind: "text", width: 9, value: ({ invoice }) => invoice.currency },
    { header: vocab.exchangeRate, kind: "number", width: 12, optional: true, value: ({ invoice }) => invoice.exchangeRate },
    {
      header: columns.subtotal,
      kind: "money",
      width: 14,
      value: ({ invoice }) => (invoice.type === "payment" ? undefined : invoice.summary.subtotal),
    },
    {
      header: columns.discount,
      kind: "money",
      width: 13,
      value: ({ invoice }) => (invoice.type === "payment" ? undefined : invoice.summary.discount),
    },
    ...breakdownColumns(sources, lang, locale),
    {
      header: columns.taxes,
      kind: "money",
      width: 13,
      value: ({ invoice }) => (invoice.type === "payment" ? undefined : invoice.summary.taxes),
    },
    {
      header: columns.withheld,
      kind: "money",
      width: 13,
      value: ({ invoice }) => (invoice.type === "payment" ? undefined : invoice.summary.withheld),
    },
    {
      header: columns.total,
      kind: "money",
      width: 14,
      value: ({ invoice }) => (invoice.type === "payment" ? invoice.paidTotal : invoice.summary.total),
    },
    { header: columns.sbsRate, kind: "number", width: 12, optional: true, value: ({ sbs }) => sbs?.rate },
    { header: columns.sbsDate, kind: "date", width: 13, optional: true, value: ({ sbs }) => excelDate(sbs?.published) },
    {
      header: columns.inSoles,
      kind: "money",
      width: 14,
      optional: true,
      value: ({ invoice, sbs }) => (sbs && invoice.summary.total !== undefined ? inSoles(invoice.summary.total, sbs.rate) : undefined),
    },
    {
      header: vocab.form,
      kind: "text",
      width: 14,
      optional: true,
      value: ({ invoice }) => (invoice.terms.form ? vocab[invoice.terms.form] : undefined),
    },
    {
      header: vocab.means(country && countries.size === 1 ? country : "PE"),
      kind: "text",
      width: 24,
      optional: true,
      value: ({ invoice }) => codeName(invoice.terms.means),
    },
    { header: vocab.method, kind: "text", width: 24, optional: true, value: ({ invoice }) => codeName(invoice.terms.method) },
    { header: vocab.use, kind: "text", width: 24, optional: true, value: ({ invoice }) => codeName(invoice.use) },
    { header: columns.related, kind: "text", width: 24, optional: true, value: ({ invoice }) => relatedOf(invoice) },
    {
      header: columns.status,
      kind: "text",
      width: 26,
      optional: true,
      value: ({ receipt }) => (receipt ? vocab.answer(receipt) : undefined),
    },
    { header: columns.sat, kind: "text", width: 30, optional: true, value: ({ sat }) => (sat ? satSummary(sat, vocab) : undefined) },
    { header: columns.uniqueId, kind: "text", width: 40, optional: true, value: ({ invoice }) => invoice.ids.uuid?.value },
    { header: columns.accessKey, kind: "text", width: 50, optional: true, value: ({ invoice }) => invoice.ids.accessKey },
  ];
  return all.filter((column) => !column.optional || sources.some((source) => column.value(source) !== undefined));
}

export function invoiceSheets(sources: SheetSource[], lang: Lang, locale: string): Sheet[] {
  const vocab = vocabulary[lang];
  const columns = vocab.columns;
  const documents = documentColumns(sources, lang, locale);
  return [
    {
      name: vocab.sheets.documents,
      columns: documents.map(({ header, kind, width }) => ({ header, kind, width })),
      rows: sources.map((source) => documents.map((column) => column.value(source))),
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
