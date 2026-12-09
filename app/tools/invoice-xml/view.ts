import type { Lang } from "~/lib/paths";
import {
  codeName,
  currencyName,
  formatDate,
  formatMoment,
  money,
  percent,
  quantity,
  unitName,
  type Vocabulary,
  vocabulary,
} from "./labels";
import type { Invoice, Party, TotalRow } from "./model";
import { inSoles, type SbsLookup } from "./sbs";

export type Field = { label: string; value: string; detail?: string };

export type PartyView = { title: string; name?: string; fields: Field[] };

export type LineView = {
  number: number;
  code?: string;
  description: string;
  quantity?: string;
  unit?: string;
  unitPrice?: string;
  discount?: string;
  amount?: string;
  free: boolean;
};

export type TotalView = { label: string; value: string; total: boolean; after: boolean };

export type PaymentView = { title: string; fields: Field[]; documents: { title: string; fields: Field[] }[] };

export type InvoiceView = {
  title: string;
  origin: string;
  status?: { ok: boolean; text: string };
  warning?: string;
  facts: Field[];
  seller: PartyView;
  buyer: PartyView;
  lines: LineView[];
  columns: { code: boolean; unit: boolean; discount: boolean };
  totals: TotalView[];
  terms: Field[];
  payments: PaymentView[];
  references: Field[];
  notes: string[];
  ids: Field[];
};

type Format = {
  vocab: Vocabulary;
  lang: Lang;
  locale: string;
  money: (value: number, currency?: string) => string;
};

function field(label: string, value: string | undefined, detail?: string): Field[] {
  return value ? [{ label, value, detail }] : [];
}

export function documentName(invoice: Invoice, lang: Lang) {
  return invoice.typeName ?? vocabulary[lang].types[invoice.type];
}

export function documentTitle(invoice: Invoice, lang: Lang) {
  return [documentName(invoice, lang), invoice.number].filter(Boolean).join(" ");
}

function partyView(title: string, party: Party, format: Format): PartyView {
  const { vocab } = format;
  return {
    title,
    name: party.name,
    fields: [
      ...field(party.taxId?.scheme ?? vocab.taxId, party.taxId?.value),
      ...field(vocab.stateRegistration, party.stateRegistration),
      ...field(vocab.tradeName, party.tradeName),
      ...field(vocab.activity, party.activity),
      ...field(vocab.address, party.address),
      ...field(vocab.postalCode, party.postalCode),
      ...field(vocab.regime, codeName(party.regime)),
    ],
  };
}

export function totalLabel(row: TotalRow, vocab: Vocabulary, locale: string) {
  const name = row.name ?? vocab.tax;
  const rate = row.rate === undefined ? "" : ` ${percent(row.rate, locale)}`;
  switch (row.kind) {
    case "subtotal":
      return vocab.subtotal;
    case "discount":
      return row.name ?? vocab.discount;
    case "services":
      return vocab.services;
    case "freight":
      return vocab.freight;
    case "insurance":
      return vocab.insurance;
    case "charge":
      return row.name ?? vocab.charges;
    case "taxable":
      return `${vocab.taxable}${rate}`;
    case "exonerated":
      return vocab.exonerated;
    case "unaffected":
      return vocab.unaffected;
    case "export":
      return vocab.exported;
    case "free":
      return vocab.givenFree;
    case "exempt":
      return vocab.exempt(name);
    case "tax":
      return `${name}${rate}`;
    case "included":
      return vocab.included(`${name}${rate}`);
    case "withholding":
      return `${vocab.withheld(name.replace(/^rete\s*/i, "") || name)}${rate}`;
    case "perception":
      return vocab.perception;
    case "withPerception":
      return vocab.withPerception;
    case "prepaid":
      return vocab.prepaid;
    case "rounding":
      return vocab.rounding;
    case "tip":
      return vocab.tip;
    case "total":
      return vocab.total;
  }
}

function termsView(invoice: Invoice, format: Format): Field[] {
  const { vocab, locale } = format;
  const terms = invoice.terms;
  const detraction = terms.detraction
    ? [
        terms.detraction.percent === undefined ? undefined : percent(terms.detraction.percent, locale),
        terms.detraction.amount === undefined ? undefined : format.money(terms.detraction.amount),
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  return [
    ...field(
      vocab.form,
      terms.form === "cash" ? vocab.cash : terms.form === "credit" ? vocab.credit : terms.form === "free" ? vocab.free : undefined,
    ),
    ...field(vocab.means(invoice.country), codeName(terms.means)),
    ...field(vocab.method, codeName(terms.method)),
    ...field(vocab.conditions, terms.conditions),
    ...field(vocab.paymentDue, terms.due && terms.due !== invoice.due ? formatDate(terms.due, locale) : undefined),
    ...field(vocab.pending, terms.pending === undefined ? undefined : format.money(terms.pending)),
    ...terms.installments.flatMap((installment, index) =>
      field(
        vocab.installment(index + 1),
        format.money(installment.amount),
        installment.due ? vocab.dueOn(formatDate(installment.due, locale)) : undefined,
      ),
    ),
    ...field(vocab.detraction, detraction),
  ];
}

function paymentsView(invoice: Invoice, format: Format): PaymentView[] {
  const { vocab, locale } = format;
  return invoice.payments.map((record) => {
    const currency = record.currency ?? invoice.currency;
    return {
      title: record.date ? vocab.paidOn(formatDate(record.date, locale)) : vocab.sections.payments,
      fields: [
        ...field(vocab.amount, record.amount === undefined ? undefined : format.money(record.amount, currency)),
        ...field(vocab.means(invoice.country), codeName(record.means)),
        ...field(vocab.exchangeRate, record.exchangeRate === undefined ? undefined : quantity(record.exchangeRate, locale)),
        ...field(vocab.operation, record.operation),
      ],
      documents: record.documents.map((document) => {
        const documentCurrency = document.currency ?? currency;
        const amountOf = (value: number | undefined) =>
          value === undefined ? undefined : format.money(value, documentCurrency);
        return {
          title: [document.series, document.folio].filter(Boolean).join("-") || document.uuid,
          fields: [
            ...field(vocab.fiscalFolio, document.uuid),
            ...field(vocab.installmentNumber, document.installment === undefined ? undefined : String(document.installment)),
            ...field(vocab.previousBalance, amountOf(document.previousBalance)),
            ...field(vocab.paid, amountOf(document.paid)),
            ...field(vocab.balance, amountOf(document.balance)),
          ],
        };
      }),
    };
  });
}

function referencesView(invoice: Invoice, format: Format): Field[] {
  const { vocab, locale } = format;
  const reason = invoice.reason;
  const reasonName = reason && (codeName(reason.code ? { code: reason.code, name: reason.name } : undefined) ?? reason.text);
  const fields: Field[] = reasonName
    ? [{ label: vocab.reason, value: reasonName, detail: reasonName === reason?.text ? undefined : reason?.text }]
    : [];
  for (const reference of invoice.references) {
    if (reference.kind === "modifies") {
      fields.push(
        ...field(
          vocab.modifies,
          [reference.type?.name ?? reference.type?.code, reference.id].filter(Boolean).join(" ") || undefined,
          reference.date ? formatDate(reference.date, locale) : undefined,
        ),
        ...field(invoice.country === "CO" ? "CUFE" : vocab.fiscalFolio, reference.uuid),
      );
    } else if (reference.kind === "related") {
      fields.push(...field(invoice.country === "BR" ? vocab.referenced : vocab.related, reference.uuid, codeName(reference.relation)));
    } else if (reference.kind === "document") {
      fields.push(
        ...field(reference.type.name ?? reference.type.code, reference.id, reference.date ? formatDate(reference.date, locale) : undefined),
      );
    } else {
      fields.push(...field(reference.kind === "order" ? vocab.order : vocab.despatch, reference.id));
    }
  }
  return fields;
}

function idsView(invoice: Invoice, format: Format): Field[] {
  const { vocab, locale } = format;
  const ids = invoice.ids;
  return [
    ...field(ids.uuid?.label === "UUID" ? vocab.fiscalFolio : (ids.uuid?.label ?? ""), ids.uuid?.value),
    ...field(vocab.stamped, formatMoment(ids.stamped?.date, ids.stamped?.time, locale)),
    ...field(vocab.issuerCertificate, ids.issuerCertificate),
    ...field(vocab.authorityCertificate, ids.authorityCertificate),
    ...field(vocab.certifier, ids.certifier),
    ...field(vocab.accessKey, ids.accessKey),
    ...field(vocab.authorization(invoice.country), ids.authorization),
    ...field(vocab.digest, ids.digest),
  ];
}

function sbsFacts(invoice: Invoice, sbs: SbsView, format: Format): Field[] {
  const { vocab, locale } = format;
  if (typeof sbs === "string") return field(vocab.sbsRate, vocab.sbsStatus[sbs]);
  const total = invoice.summary.total;
  return [
    ...field(vocab.sbsRate, quantity(sbs.rate, locale), vocab.publishedOn(formatDate(sbs.published, locale))),
    ...field(vocab.inSoles, total === undefined ? undefined : format.money(inSoles(total, sbs.rate), "PEN")),
  ];
}

export type SbsView = SbsLookup | "loading" | "failed";

export function invoiceView(
  invoice: Invoice,
  lang: Lang,
  locale: string,
  options: { printable?: (text: string) => boolean; sbs?: SbsView } = {},
): InvoiceView {
  const vocab = vocabulary[lang];
  const format: Format = {
    vocab,
    lang,
    locale,
    money: (value, currency = invoice.currency) => money(value, currency, locale, options.printable),
  };
  const validation = invoice.ids.validation;
  const validatedAt = validation ? formatMoment(validation.date, validation.time, locale) : undefined;
  const totals: TotalView[] =
    invoice.type === "payment"
      ? invoice.paidTotal === undefined
        ? []
        : [{ label: vocab.paidTotal, value: format.money(invoice.paidTotal), total: true, after: false }]
      : invoice.totals.map((row) => ({
          label: totalLabel(row, format.vocab, format.locale),
          value: format.money(row.amount),
          total: row.kind === "total",
          after: row.after === true,
        }));
  return {
    title: documentTitle(invoice, lang),
    origin: `${vocab.countries[invoice.country]} · ${vocab.authorities[invoice.country]}`,
    status: validation
      ? {
          ok: validation.status === "validated",
          text:
            validation.status === "validated"
              ? vocab.validated(invoice.country, validatedAt)
              : vocab.rejected(invoice.country, validatedAt),
        }
      : undefined,
    warning: invoice.ids.testing ? vocab.testing : undefined,
    facts: [
      ...field(vocab.issued, formatMoment(invoice.issued, invoice.time, locale)),
      ...field(vocab.due, invoice.due ? formatDate(invoice.due, locale) : undefined),
      ...field(vocab.series, invoice.series),
      ...field(vocab.nature, invoice.nature?.name, invoice.nature?.detail),
      ...field(vocab.currency, currencyName(invoice.currency, lang, locale)),
      ...field(vocab.exchangeRate, invoice.exchangeRate === undefined ? undefined : quantity(invoice.exchangeRate, locale)),
      ...(options.sbs ? sbsFacts(invoice, options.sbs, format) : []),
      ...field(vocab.place, invoice.place),
      ...field(vocab.use, codeName(invoice.use)),
    ],
    seller: partyView(vocab.sections.seller, invoice.seller, format),
    buyer: partyView(vocab.sections.buyer, invoice.buyer, format),
    lines: invoice.lines.map((line, index) => ({
      number: index + 1,
      code: line.code,
      description: line.description,
      quantity: line.quantity === undefined ? undefined : quantity(line.quantity, locale),
      unit: unitName(line.unit, lang),
      unitPrice:
        line.unitPrice === undefined
          ? undefined
          : line.priceQuantity === undefined
            ? format.money(line.unitPrice)
            : `${format.money(line.unitPrice)} ${vocab.per(quantity(line.priceQuantity, locale))}`,
      discount: line.discount ? format.money(line.discount) : undefined,
      amount: line.amount === undefined ? undefined : format.money(line.amount),
      free: line.free === true,
    })),
    columns: {
      code: invoice.lines.some((line) => line.code),
      unit: invoice.lines.some((line) => unitName(line.unit, lang)),
      discount: invoice.lines.some((line) => line.discount),
    },
    totals,
    terms: termsView(invoice, format),
    payments: paymentsView(invoice, format),
    references: referencesView(invoice, format),
    notes: invoice.notes,
    ids: idsView(invoice, format),
  };
}

export function documentTotal(invoice: Invoice) {
  return invoice.type === "payment" ? invoice.paidTotal : invoice.summary.total;
}

export function invoiceSummary(invoice: Invoice, lang: Lang, locale: string) {
  const total = documentTotal(invoice);
  return [
    documentTitle(invoice, lang),
    invoice.issued ? formatDate(invoice.issued, locale, "medium") : undefined,
    total === undefined ? undefined : money(total, invoice.currency, locale),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function fileStem(invoice: Invoice, fallback: string) {
  const stem = [invoice.seller.taxId?.value, invoice.number]
    .filter(Boolean)
    .join("-")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return stem || fallback;
}
