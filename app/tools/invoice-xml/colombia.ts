import {
  coded,
  colombiaCreditReasons,
  colombiaDebitReasons,
  colombiaDocumentTypes,
  colombiaIdentity,
  colombiaPaymentMeans,
  colombiaTaxes,
} from "./catalogs";
import type { Identifiers, Invoice, Line, Party, Receipt, Reference, TotalRow } from "./model";
import { dianQrText, dianSearchUrl } from "./qr";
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
  ubl,
} from "./ubl";
import { descendant, parseXml, type XmlElement } from "./xml";

export function isColombia(root: XmlElement) {
  if (text(root, "cbc:ProfileID").startsWith("DIAN")) return true;
  if (descendant(at(root, "ext:UBLExtensions"), ubl.sts, "DianExtensions")) return true;
  if (/^CU[DFS][ES]?-/.test(attributeOf(at(root, "cbc:UUID"), "schemeName") ?? "")) return true;
  const supplier = at(root, "cac:AccountingSupplierParty/cac:Party");
  return attributeOf(at(supplier, "cac:PartyTaxScheme/cbc:CompanyID"), "schemeAgencyID") === "195";
}

function identity(element: XmlElement | undefined) {
  const id = clean(textOf(element));
  if (!id) return undefined;
  const kind = attributeOf(element, "schemeName");
  const check = clean(attributeOf(element, "schemeID"));
  const scheme = kind ? (colombiaIdentity[kind] ?? kind) : undefined;
  const withCheck = check && (kind === "31" || (!kind && /^\d$/.test(check))) ? `${id}-${check}` : id;
  return { scheme: scheme ?? (check ? "NIT" : undefined), value: withCheck };
}

function party(element: XmlElement | undefined): Party {
  const taxScheme = at(element, "cac:PartyTaxScheme");
  const legal = at(element, "cac:PartyLegalEntity");
  const tradeName = clean(text(element, "cac:PartyName/cbc:Name"));
  const name = clean(text(taxScheme, "cbc:RegistrationName")) ?? clean(text(legal, "cbc:RegistrationName")) ?? tradeName;
  const address = at(element, "cac:PhysicalLocation/cac:Address") ?? at(taxScheme, "cac:RegistrationAddress");
  return {
    name,
    tradeName: tradeName && tradeName.toLowerCase() !== name?.toLowerCase() ? tradeName : undefined,
    taxId:
      identity(at(taxScheme, "cbc:CompanyID")) ??
      identity(at(legal, "cbc:CompanyID")) ??
      identity(at(element, "cac:PartyIdentification/cbc:ID")),
    address: joinAddress([
      text(address, "cac:AddressLine/cbc:Line"),
      text(address, "cbc:CityName"),
      text(address, "cbc:CountrySubentity"),
    ]),
  };
}

function lines(root: XmlElement): Line[] {
  return lineElements(root).map(({ line, quantity }) => {
    const item = at(line, "cac:Item");
    const lineAmount = amount(line, "cbc:LineExtensionAmount");
    const baseQuantity = amount(line, "cac:Price/cbc:BaseQuantity");
    const discounts = allowanceCharges(line).filter((entry) => !entry.charge);
    return {
      code:
        clean(text(item, "cac:SellersItemIdentification/cbc:ID")) ?? clean(text(item, "cac:StandardItemIdentification/cbc:ID")),
      description: descriptionOf(item),
      quantity: decimal(textOf(quantity)),
      unit: { code: clean(attributeOf(quantity, "unitCode")) },
      unitPrice: amount(line, "cac:Price/cbc:PriceAmount"),
      priceQuantity: baseQuantity !== undefined && baseQuantity !== 1 ? baseQuantity : undefined,
      discount: sum(discounts.map((entry) => entry.amount)),
      amount: lineAmount,
      free: lineAmount === 0 && at(line, "cac:PricingReference") ? true : undefined,
    };
  });
}

function taxRows(root: XmlElement, path: string, kind: "tax" | "withholding", after?: boolean): TotalRow[] {
  return all(root, path).flatMap((subtotal) => {
    const tax = amount(subtotal, "cbc:TaxAmount");
    if (tax === undefined) return [];
    const scheme = text(subtotal, "cac:TaxCategory/cac:TaxScheme/cbc:ID");
    const name = clean(text(subtotal, "cac:TaxCategory/cac:TaxScheme/cbc:Name")) ?? colombiaTaxes[scheme] ?? scheme;
    return [{ kind, name, rate: amount(subtotal, "cac:TaxCategory/cbc:Percent"), amount: tax, after }];
  });
}

function totals(root: XmlElement) {
  const monetary = monetaryTotal(root);
  const rows: TotalRow[] = [];
  const push = (row: Omit<TotalRow, "amount"> & { amount: number | undefined }) => {
    if (row.amount !== undefined && row.amount !== 0) rows.push({ ...row, amount: row.amount });
  };
  const subtotal = amount(monetary, "cbc:LineExtensionAmount");
  if (subtotal !== undefined) rows.push({ kind: "subtotal", amount: subtotal });
  const discount = amount(monetary, "cbc:AllowanceTotalAmount");
  push({ kind: "discount", amount: discount });
  push({ kind: "charge", amount: amount(monetary, "cbc:ChargeTotalAmount") });
  const taxes = taxRows(root, "cac:TaxTotal/cac:TaxSubtotal", "tax");
  rows.push(...taxes);
  push({ kind: "prepaid", amount: amount(monetary, "cbc:PrepaidAmount") });
  push({ kind: "rounding", amount: amount(monetary, "cbc:PayableRoundingAmount") });
  const total = amount(monetary, "cbc:PayableAmount");
  if (total !== undefined) rows.push({ kind: "total", amount: total });
  const withholdings = taxRows(root, "cac:WithholdingTaxTotal/cac:TaxSubtotal", "withholding", true);
  rows.push(...withholdings);
  return {
    rows,
    summary: {
      subtotal,
      discount,
      taxes: sum(taxes.map((row) => row.amount)),
      withheld: sum(withholdings.map((row) => row.amount)),
      total,
    },
  };
}

function references(root: XmlElement): Reference[] {
  const found: Reference[] = [];
  for (const billing of all(root, "cac:BillingReference/cac:InvoiceDocumentReference")) {
    found.push({
      kind: "modifies",
      id: clean(text(billing, "cbc:ID")),
      uuid: clean(text(billing, "cbc:UUID")),
      date: clean(text(billing, "cbc:IssueDate")),
    });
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

function taxTotals(root: XmlElement) {
  let vat = 0;
  let others = 0;
  for (const total of all(root, "cac:TaxTotal")) {
    const amount = decimal(text(total, "cbc:TaxAmount")) ?? 0;
    if (text(total, "cac:TaxSubtotal/cac:TaxCategory/cac:TaxScheme/cbc:ID") === "01") vat += amount;
    else others += amount;
  }
  return { vat, others };
}

function qrOf(root: XmlElement, label: string, key: string | undefined, testing: boolean) {
  const given = textOf(descendant(at(root, "ext:UBLExtensions"), ubl.sts, "QRCode"));
  if (/^NumFac:/m.test(given)) return given;
  if (!key) return given || undefined;
  const monetary = monetaryTotal(root);
  const { vat, others } = taxTotals(root);
  return dianQrText({
    number: text(root, "cbc:ID"),
    date: text(root, "cbc:IssueDate"),
    time: text(root, "cbc:IssueTime"),
    issuer: text(root, "cac:AccountingSupplierParty/cac:Party/cac:PartyTaxScheme/cbc:CompanyID"),
    buyer: text(root, "cac:AccountingCustomerParty/cac:Party/cac:PartyTaxScheme/cbc:CompanyID"),
    subtotal: amount(monetary, "cbc:LineExtensionAmount") ?? 0,
    vat,
    otherTaxes: others,
    total: amount(monetary, "cbc:PayableAmount") ?? 0,
    label,
    key,
    url: /^https:\/\/\S+$/.test(given) ? given : dianSearchUrl(key, testing),
  });
}

export function mapColombia(root: XmlElement, validation?: Identifiers["validation"]): Invoice {
  const typeCode =
    root.local === "CreditNote"
      ? (clean(text(root, "cbc:CreditNoteTypeCode")) ?? "91")
      : root.local === "DebitNote"
        ? "92"
        : clean(text(root, "cbc:InvoiceTypeCode"));
  const type = root.local === "CreditNote" ? "credit" : root.local === "DebitNote" ? "debit" : (colombiaDocumentTypes[typeCode ?? ""] ?? "other");
  const profile = clean(text(root, "cbc:ProfileID"));
  const uuid = at(root, "cbc:UUID");
  const uuidLabel = /^(CU[A-Z]{2})/.exec(attributeOf(uuid, "schemeName") ?? "")?.[1] ?? (type === "invoice" || type === "export" ? "CUFE" : "CUDE");
  const means = at(root, "cac:PaymentMeans");
  const form = text(means, "cbc:ID");
  const discrepancy = at(root, "cac:DiscrepancyResponse");
  const reasonCode = clean(text(discrepancy, "cbc:ResponseCode"));
  const { rows, summary } = totals(root);
  const key = clean(textOf(uuid));
  const testing = text(root, "cbc:ProfileExecutionID") === "2";
  return {
    country: "CO",
    type,
    typeCode,
    typeName: type === "other" ? profile?.replace(/^DIAN 2\.1:\s*/, "") : undefined,
    number: clean(text(root, "cbc:ID")),
    issued: clean(text(root, "cbc:IssueDate")),
    time: timeOf(text(root, "cbc:IssueTime")),
    due: clean(text(root, "cbc:DueDate")),
    currency: clean(text(root, "cbc:DocumentCurrencyCode")) ?? "COP",
    seller: party(at(root, "cac:AccountingSupplierParty/cac:Party")),
    buyer: party(at(root, "cac:AccountingCustomerParty/cac:Party")),
    lines: lines(root),
    totals: rows,
    summary,
    terms: {
      form: form === "1" ? "cash" : form === "2" ? "credit" : undefined,
      means: coded(clean(text(means, "cbc:PaymentMeansCode")), colombiaPaymentMeans),
      due: clean(text(means, "cbc:PaymentDueDate")),
      installments: [],
    },
    payments: [],
    references: references(root),
    reason: discrepancy
      ? {
          ...coded(reasonCode, root.local === "DebitNote" ? colombiaDebitReasons : colombiaCreditReasons),
          text: clean(text(discrepancy, "cbc:Description")),
        }
      : undefined,
    notes: all(root, "cbc:Note").map(textOf).filter(Boolean),
    ids: {
      uuid: key ? { label: uuidLabel, value: textOf(uuid) } : undefined,
      validation,
      testing: testing ? true : undefined,
      qr: qrOf(root, uuidLabel, key, testing),
    },
  };
}

function responseStatus(code: string | undefined): "validated" | "rejected" | undefined {
  return code === "02" ? "validated" : code === "04" ? "rejected" : undefined;
}

export function mapDianReceipt(root: XmlElement): Receipt {
  const response = at(root, "cac:DocumentResponse/cac:Response");
  const code = clean(text(response, "cbc:ResponseCode"));
  const status = responseStatus(code);
  return {
    authority: "DIAN",
    reference: clean(text(root, "cac:DocumentResponse/cac:DocumentReference/cbc:ID")),
    issuer: clean(text(root, "cac:ReceiverParty/cac:PartyTaxScheme/cbc:CompanyID")),
    uuid: clean(text(root, "cac:DocumentResponse/cac:DocumentReference/cbc:UUID")),
    status: status === "validated" ? "accepted" : status === "rejected" ? "rejected" : "other",
    code,
    description: clean(text(response, "cbc:Description")),
    date: clean(text(root, "cbc:IssueDate")),
    time: timeOf(text(root, "cbc:IssueTime")),
  };
}

export function isDianResponse(root: XmlElement) {
  return text(root, "cbc:ProfileID").startsWith("DIAN");
}

export function unwrapAttached(root: XmlElement) {
  const inner = parseXml(text(root, "cac:Attachment/cac:ExternalReference/cbc:Description"));
  const reference = at(root, "cac:ParentDocumentLineReference/cac:DocumentReference");
  const verification = at(reference, "cac:ResultOfVerification");
  let code = clean(text(verification, "cbc:ValidationResultCode"));
  let date = clean(text(verification, "cbc:ValidationDate"));
  let time = timeOf(text(verification, "cbc:ValidationTime"));
  if (!code) {
    const embedded = clean(text(reference, "cac:Attachment/cac:ExternalReference/cbc:Description"));
    try {
      const response = embedded ? parseXml(embedded) : undefined;
      if (response && response.ns === ubl.response) {
        code = clean(text(response, "cac:DocumentResponse/cac:Response/cbc:ResponseCode"));
        date = clean(text(response, "cbc:IssueDate"));
        time = timeOf(text(response, "cbc:IssueTime"));
      }
    } catch {
      code = undefined;
    }
  }
  const status = responseStatus(code);
  return { inner, validation: status ? { status, date, time } : undefined };
}
