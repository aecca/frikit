import {
  coded,
  peruCreditReasons,
  peruDebitReasons,
  peruDocumentNames,
  peruDocumentTypes,
  peruIdentity,
  peruTaxes,
} from "./catalogs";
import type { Identifiers, Invoice, Line, Party, PaymentTerms, Receipt, Reference, TotalRow } from "./model";
import { sunatQrText } from "./qr";
import {
  all,
  allowanceCharges,
  amount,
  at,
  attributeOf,
  clean,
  decimal,
  descriptionOf,
  joinAddress,
  lineElements,
  monetaryTotal,
  sum,
  text,
  textOf,
  timeOf,
} from "./ubl";
import { descendant, type XmlElement } from "./xml";

const sunat = "PE:SUNAT";
const signature = "http://www.w3.org/2000/09/xmldsig#";

export function isPeru(root: XmlElement) {
  if (attributeOf(at(root, "cbc:CustomizationID"), "schemeAgencyName") === sunat) return true;
  if (attributeOf(at(root, "cbc:InvoiceTypeCode"), "listAgencyName") === sunat) return true;
  const supplier = at(root, "cac:AccountingSupplierParty/cac:Party");
  const id = at(supplier, "cac:PartyIdentification/cbc:ID") ?? at(supplier, "cac:PartyTaxScheme/cbc:CompanyID");
  return attributeOf(id, "schemeID") === "6" && /^\d{11}$/.test(textOf(id));
}

function party(element: XmlElement | undefined): Party {
  const idElement = at(element, "cac:PartyIdentification/cbc:ID") ?? at(element, "cac:PartyTaxScheme/cbc:CompanyID");
  const value = clean(textOf(idElement));
  const scheme = attributeOf(idElement, "schemeID");
  const legalName = clean(text(element, "cac:PartyLegalEntity/cbc:RegistrationName"));
  const tradeName = clean(text(element, "cac:PartyName/cbc:Name"));
  const name = legalName ?? clean(text(element, "cac:PartyTaxScheme/cbc:RegistrationName")) ?? tradeName;
  const address = at(element, "cac:PartyLegalEntity/cac:RegistrationAddress");
  return {
    name,
    tradeName: tradeName && tradeName !== name ? tradeName : undefined,
    taxId: value ? { scheme: scheme ? (peruIdentity[scheme] ?? scheme) : undefined, value } : undefined,
    address: joinAddress([
      text(address, "cac:AddressLine/cbc:Line"),
      text(address, "cbc:CitySubdivisionName"),
      text(address, "cbc:District"),
      text(address, "cbc:CityName"),
      text(address, "cbc:CountrySubentity"),
    ]),
  };
}

function taxSubtotals(element: XmlElement | undefined) {
  return all(element, "cac:TaxTotal/cac:TaxSubtotal").map((subtotal) => ({
    scheme: text(subtotal, "cac:TaxCategory/cac:TaxScheme/cbc:ID"),
    name: clean(text(subtotal, "cac:TaxCategory/cac:TaxScheme/cbc:Name")),
    rate: amount(subtotal, "cac:TaxCategory/cbc:Percent"),
    base: amount(subtotal, "cbc:TaxableAmount"),
    tax: amount(subtotal, "cbc:TaxAmount"),
  }));
}

function lines(root: XmlElement): { lines: Line[]; rates: Map<string, Set<number>> } {
  const rates = new Map<string, Set<number>>();
  const result = lineElements(root).map(({ line, quantity }) => {
    for (const subtotal of taxSubtotals(line)) {
      if (subtotal.rate === undefined || !subtotal.scheme) continue;
      const known = rates.get(subtotal.scheme) ?? new Set<number>();
      known.add(subtotal.rate);
      rates.set(subtotal.scheme, known);
    }
    const prices = all(line, "cac:PricingReference/cac:AlternativeConditionPrice");
    const referential = prices.find((price) => text(price, "cbc:PriceTypeCode") === "02");
    const discounts = allowanceCharges(line).filter((entry) => !entry.charge && (entry.code === "00" || entry.code === "01"));
    const item = at(line, "cac:Item");
    return {
      code: clean(text(item, "cac:SellersItemIdentification/cbc:ID")),
      description: descriptionOf(item),
      quantity: decimal(textOf(quantity)),
      unit: { code: clean(attributeOf(quantity, "unitCode")) },
      unitPrice: referential ? amount(referential, "cbc:PriceAmount") : amount(line, "cac:Price/cbc:PriceAmount"),
      discount: sum(discounts.map((entry) => entry.amount)),
      amount: amount(line, "cbc:LineExtensionAmount"),
      free: referential ? true : undefined,
    };
  });
  return { lines: result, rates };
}

function totals(root: XmlElement, items: Line[], rates: Map<string, Set<number>>) {
  const monetary = monetaryTotal(root);
  const charges = allowanceCharges(root);
  const subtotals = taxSubtotals(root);
  const rows: TotalRow[] = [];
  const after: TotalRow[] = [];
  const push = (target: TotalRow[], row: Omit<TotalRow, "amount"> & { amount: number | undefined }) => {
    if (row.amount !== undefined && row.amount !== 0) target.push({ ...row, amount: row.amount });
  };

  const globalDiscount = sum(charges.filter((entry) => !entry.charge && entry.code === "02").map((entry) => entry.amount));
  push(rows, { kind: "discount", amount: globalDiscount });
  const globalCharge = sum(charges.filter((entry) => entry.charge && entry.code === "49").map((entry) => entry.amount));
  push(rows, { kind: "charge", amount: globalCharge });

  const base = (kind: string) =>
    sum(subtotals.filter((subtotal) => peruTaxes[subtotal.scheme]?.kind === kind).map((subtotal) => subtotal.base));
  const categories = rows.length;
  push(rows, { kind: "taxable", amount: sum(subtotals.filter((subtotal) => subtotal.scheme === "1000" || subtotal.scheme === "1016").map((subtotal) => subtotal.base)) });
  push(rows, { kind: "exonerated", amount: base("exonerated") });
  push(rows, { kind: "unaffected", amount: base("unaffected") });
  push(rows, { kind: "export", amount: base("export") });
  if (rows.length === categories) push(rows, { kind: "subtotal", amount: amount(monetary, "cbc:LineExtensionAmount") });

  const otherDiscounts = amount(monetary, "cbc:AllowanceTotalAmount");
  push(rows, { kind: "discount", amount: otherDiscounts });

  for (const subtotal of subtotals) {
    const known = peruTaxes[subtotal.scheme];
    if (known && known.kind !== "tax") continue;
    const lineRates = rates.get(subtotal.scheme);
    const rate = subtotal.rate ?? (lineRates?.size === 1 ? [...lineRates][0] : undefined);
    const always = subtotal.scheme === "1000" || subtotal.scheme === "1016";
    const row = { kind: "tax" as const, name: subtotal.name ?? known?.name ?? subtotal.scheme, rate, amount: subtotal.tax ?? 0 };
    if (always || row.amount !== 0) rows.push(row);
  }

  push(rows, { kind: "charge", amount: amount(monetary, "cbc:ChargeTotalAmount") });
  push(rows, { kind: "prepaid", amount: amount(monetary, "cbc:PrepaidAmount") });
  push(rows, { kind: "rounding", amount: amount(monetary, "cbc:PayableRoundingAmount") });
  const total = amount(monetary, "cbc:PayableAmount");
  if (total !== undefined) rows.push({ kind: "total", amount: total });

  push(after, { kind: "free", amount: base("free"), after: true });
  push(after, {
    kind: "withholding",
    name: "IGV",
    amount: sum(charges.filter((entry) => !entry.charge && entry.code === "62").map((entry) => entry.amount)),
    after: true,
  });
  push(after, {
    kind: "perception",
    amount: sum(charges.filter((entry) => entry.charge && ["51", "52", "53"].includes(entry.code)).map((entry) => entry.amount)),
    after: true,
  });
  const perception = all(root, "cac:PaymentTerms").find((terms) => text(terms, "cbc:ID") === "Percepcion");
  push(after, { kind: "withPerception", amount: amount(perception, "cbc:Amount"), after: true });

  const taxes = sum(rows.filter((row) => row.kind === "tax").map((row) => row.amount));
  const sold = items.filter((line) => !line.free);
  return {
    rows: [...rows, ...after],
    summary: {
      subtotal: sold.length > 0 ? sum([...sold.map((line) => line.amount), globalCharge]) : amount(monetary, "cbc:LineExtensionAmount"),
      discount: sum([globalDiscount, otherDiscounts]),
      taxes,
      withheld: after.find((row) => row.kind === "withholding")?.amount,
      total,
    },
  };
}

function paymentTerms(root: XmlElement): PaymentTerms {
  const terms: PaymentTerms = { installments: [] };
  for (const entry of all(root, "cac:PaymentTerms")) {
    const means = text(entry, "cbc:PaymentMeansID");
    const percent = amount(entry, "cbc:PaymentPercent");
    if (percent !== undefined) {
      terms.detraction = { percent, amount: amount(entry, "cbc:Amount") };
      continue;
    }
    if (text(entry, "cbc:ID") !== "FormaPago") continue;
    if (/^contado$/i.test(means)) terms.form = "cash";
    else if (/^credito$/i.test(means)) {
      terms.form = "credit";
      terms.pending = amount(entry, "cbc:Amount");
    } else if (/^cuota\d+$/i.test(means)) {
      const value = amount(entry, "cbc:Amount");
      if (value !== undefined) terms.installments.push({ amount: value, due: clean(text(entry, "cbc:PaymentDueDate")) });
    }
  }
  return terms;
}

function references(root: XmlElement): Reference[] {
  const found: Reference[] = [];
  for (const billing of all(root, "cac:BillingReference/cac:InvoiceDocumentReference")) {
    const type = clean(text(billing, "cbc:DocumentTypeCode"));
    found.push({ kind: "modifies", id: clean(text(billing, "cbc:ID")), type: type ? { code: type, name: peruDocumentNames[type] } : undefined });
  }
  for (const order of all(root, "cac:OrderReference")) {
    const id = clean(text(order, "cbc:ID"));
    if (id) found.push({ kind: "order", id });
  }
  for (const despatch of all(root, "cac:DespatchDocumentReference")) {
    const id = clean(text(despatch, "cbc:ID"));
    if (id) found.push({ kind: "despatch", id });
  }
  return found;
}

function identifiers(root: XmlElement, typeCode: string): Identifiers {
  const digest = clean(textOf(descendant(at(root, "ext:UBLExtensions"), signature, "DigestValue")));
  const ruc = clean(text(root, "cac:AccountingSupplierParty/cac:Party/cac:PartyIdentification/cbc:ID"));
  const id = clean(text(root, "cbc:ID"));
  if (!ruc || !id) return digest ? { digest } : {};
  const dash = id.indexOf("-");
  const buyer = at(root, "cac:AccountingCustomerParty/cac:Party/cac:PartyIdentification/cbc:ID");
  const igv = all(root, "cac:TaxTotal/cac:TaxSubtotal").find((subtotal) => text(subtotal, "cac:TaxCategory/cac:TaxScheme/cbc:ID") === "1000");
  return {
    qr: sunatQrText({
      ruc,
      type: typeCode,
      series: dash < 0 ? undefined : id.slice(0, dash),
      number: dash < 0 ? id : id.slice(dash + 1),
      igv: text(igv, "cbc:TaxAmount"),
      total: text(monetaryTotal(root), "cbc:PayableAmount"),
      issued: text(root, "cbc:IssueDate"),
      buyerType: attributeOf(buyer, "schemeID")?.trim(),
      buyerId: textOf(buyer),
      digest,
    }),
    digest,
  };
}

export function mapPeru(root: XmlElement): Invoice {
  const typeCode =
    root.local === "CreditNote" ? "07" : root.local === "DebitNote" ? "08" : clean(text(root, "cbc:InvoiceTypeCode")) ?? "01";
  const { lines: items, rates } = lines(root);
  const { rows, summary } = totals(root, items, rates);
  const terms = paymentTerms(root);
  const discrepancy = at(root, "cac:DiscrepancyResponse");
  const reasonCode = clean(text(discrepancy, "cbc:ResponseCode"));
  const reasons = root.local === "DebitNote" ? peruDebitReasons : peruCreditReasons;
  return {
    country: "PE",
    type: peruDocumentTypes[typeCode] ?? "other",
    typeCode,
    number: clean(text(root, "cbc:ID")),
    issued: clean(text(root, "cbc:IssueDate")),
    time: timeOf(text(root, "cbc:IssueTime")),
    due: clean(text(root, "cbc:DueDate")),
    currency: clean(text(root, "cbc:DocumentCurrencyCode")) ?? "PEN",
    seller: party(at(root, "cac:AccountingSupplierParty/cac:Party")),
    buyer: party(at(root, "cac:AccountingCustomerParty/cac:Party")),
    lines: items,
    totals: rows,
    summary,
    terms,
    payments: [],
    references: references(root),
    reason: discrepancy
      ? { ...coded(reasonCode, reasons), text: clean(text(discrepancy, "cbc:Description")) }
      : undefined,
    notes: all(root, "cbc:Note").map(textOf).filter(Boolean),
    ids: identifiers(root, typeCode),
  };
}

export function mapSunatReceipt(root: XmlElement): Receipt {
  const response = at(root, "cac:DocumentResponse/cac:Response");
  const code = clean(text(response, "cbc:ResponseCode"));
  const observed = all(root, "cbc:Note").some((note) => textOf(note) !== "");
  return {
    authority: "SUNAT",
    reference: clean(text(response, "cbc:ReferenceID")) ?? clean(text(root, "cac:DocumentResponse/cac:DocumentReference/cbc:ID")),
    issuer: clean(text(root, "cac:ReceiverParty/cac:PartyIdentification/cbc:ID"))?.replace(/^\d-/, ""),
    status: code === undefined ? "other" : code === "0" ? (observed ? "observed" : "accepted") : "rejected",
    code,
    description: clean(text(response, "cbc:Description")),
    date: clean(text(root, "cbc:ResponseDate")),
    time: timeOf(text(root, "cbc:ResponseTime")),
  };
}
