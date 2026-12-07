import type { Country, DocumentType, Invoice, Receipt } from "./model";

type Listed<T> = { id: string } & T;

export type BatchGroup = {
  key: string;
  invoice: Invoice;
  count: number;
  subtotal?: number;
  taxes?: number;
  total?: number;
};

export type BatchSummary = { from?: string; to?: string; groups: BatchGroup[] };

const authorityCountry: Record<Receipt["authority"], Country> = { SUNAT: "PE", DIAN: "CO" };

const typeOrder: DocumentType[] = ["invoice", "export", "receipt", "debit", "credit", "payment", "transfer", "payroll", "other"];

function plus(current: number | undefined, value: number | undefined) {
  return value === undefined ? current : Number(((current ?? 0) + value).toFixed(6));
}

function moment(receipt: Receipt) {
  return `${receipt.date ?? ""}T${receipt.time ?? ""}`;
}

export function ownTaxId(invoices: Invoice[]) {
  const counts = new Map<string, number>();
  for (const invoice of invoices) {
    const ids = new Set([invoice.seller.taxId?.value, invoice.buyer.taxId?.value].filter((id): id is string => Boolean(id)));
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const [first, second] = [...counts].sort(([, a], [, b]) => b - a);
  if (!first || first[1] < 2 || first[1] * 2 <= invoices.length || (second && second[1] === first[1])) return undefined;
  return first[0];
}

export function otherParty(invoice: Invoice, own: string | undefined) {
  return own !== undefined && invoice.seller.taxId?.value === own ? invoice.buyer : invoice.seller;
}

export type ListShape = {
  side: "buyer" | "seller" | "both";
  scheme?: string;
  authority?: Receipt["authority"];
  answers: boolean;
};

export function listShape(entries: { invoice: Invoice; receipt?: Receipt }[], own: string | undefined): ListShape {
  const sides = new Set(entries.map(({ invoice }) => (own !== undefined && invoice.seller.taxId?.value === own ? "buyer" : "seller")));
  const schemes = new Set(entries.map(({ invoice }) => otherParty(invoice, own).taxId?.scheme ?? ""));
  const authorities = new Set(entries.flatMap(({ receipt }) => (receipt ? [receipt.authority] : [])));
  const [side] = sides;
  const [scheme] = schemes;
  const [authority] = authorities;
  return {
    side: sides.size === 1 ? side : "both",
    scheme: schemes.size === 1 && scheme ? scheme : undefined,
    authority: authorities.size === 1 ? authority : undefined,
    answers: authorities.size > 0,
  };
}

export function matchReceipts(invoices: Listed<{ invoice: Invoice }>[], receipts: Listed<{ receipt: Receipt }>[]) {
  const byNumber = new Map<string, Listed<{ invoice: Invoice }>[]>();
  const byUuid = new Map<string, Listed<{ invoice: Invoice }>>();
  for (const entry of invoices) {
    if (entry.invoice.number) byNumber.set(entry.invoice.number, [...(byNumber.get(entry.invoice.number) ?? []), entry]);
    if (entry.invoice.ids.uuid) byUuid.set(entry.invoice.ids.uuid.value.toLowerCase(), entry);
  }
  const byInvoice = new Map<string, Receipt>();
  const attached = new Set<string>();
  for (const { id, receipt } of receipts) {
    const country = authorityCountry[receipt.authority];
    const exact = receipt.uuid ? byUuid.get(receipt.uuid.toLowerCase()) : undefined;
    const candidates = exact
      ? [exact]
      : (byNumber.get(receipt.reference ?? "") ?? []).filter(
          ({ invoice }) => !receipt.issuer || invoice.seller.taxId?.value === receipt.issuer,
        );
    const matched = candidates.filter(({ invoice }) => invoice.country === country);
    if (matched.length !== 1) continue;
    const [{ id: invoiceId }] = matched;
    attached.add(id);
    const current = byInvoice.get(invoiceId);
    if (!current || moment(receipt) > moment(current)) byInvoice.set(invoiceId, receipt);
  }
  return { byInvoice, attached };
}

export function groupKey(invoice: Invoice) {
  return [invoice.country, invoice.type, invoice.typeName ?? "", invoice.currency].join("|");
}

export function batchSummary(invoices: Invoice[]): BatchSummary {
  const groups = new Map<string, BatchGroup>();
  let from: string | undefined;
  let to: string | undefined;
  for (const invoice of invoices) {
    if (invoice.issued) {
      if (!from || invoice.issued < from) from = invoice.issued;
      if (!to || invoice.issued > to) to = invoice.issued;
    }
    const key = groupKey(invoice);
    const group = groups.get(key) ?? { key, invoice, count: 0 };
    const payment = invoice.type === "payment";
    group.count += 1;
    group.subtotal = plus(group.subtotal, payment ? undefined : invoice.summary.subtotal);
    group.taxes = plus(group.taxes, payment ? undefined : invoice.summary.taxes);
    group.total = plus(group.total, payment ? invoice.paidTotal : invoice.summary.total);
    groups.set(key, group);
  }
  const sorted = [...groups.values()].sort(
    (a, b) =>
      typeOrder.indexOf(a.invoice.type) - typeOrder.indexOf(b.invoice.type) ||
      a.invoice.currency.localeCompare(b.invoice.currency) ||
      a.key.localeCompare(b.key),
  );
  return { from, to, groups: sorted };
}
