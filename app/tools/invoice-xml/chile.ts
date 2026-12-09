import {
  chileCurrencies,
  chileDocumentNames,
  chileDocumentTypes,
  chilePaymentMeans,
  chileReferenceReasons,
  chileTaxes,
  coded,
} from "./catalogs";
import type { Identifiers, Invoice, Line, Party, PaymentTerms, Reference, TotalRow } from "./model";
import { clean, decimal, joinAddress, sum } from "./ubl";
import { child, childAt, childrenAt, elementsOf, textOf, type XmlElement, type XmlNode } from "./xml";

export const siiDte = "http://www.sii.cl/SiiDte";

const at = (element: XmlElement | undefined, path: string) => childAt(element, siiDte, path);
const all = (element: XmlElement | undefined, path: string) => childrenAt(element, siiDte, path);
const text = (element: XmlElement | undefined, path: string) => clean(textOf(at(element, path)));
const number = (element: XmlElement | undefined, path: string) => decimal(textOf(at(element, path)));

const exportTypes = new Set(["110", "111", "112"]);
const noteTypes = new Set(["55", "56", "60", "61", "111", "112"]);

export function isChile(root: XmlElement) {
  return root.ns === siiDte && (root.local === "DTE" || child(root, siiDte, "SetDTE") !== undefined);
}

function documentOf(dte: XmlElement) {
  return elementsOf(dte).find((node) => node.ns === siiDte && child(node, siiDte, "Encabezado"));
}

function issuer(element: XmlElement | undefined): Party {
  const rut = text(element, "RUTEmisor");
  return {
    name: text(element, "RznSoc") ?? text(element, "RznSocEmisor"),
    taxId: rut ? { scheme: "RUT", value: rut } : undefined,
    activity: text(element, "GiroEmis") ?? text(element, "GiroEmisor"),
    address: joinAddress([text(element, "DirOrigen"), text(element, "CmnaOrigen"), text(element, "CiudadOrigen")]),
  };
}

function receiver(element: XmlElement | undefined): Party {
  const rut = text(element, "RUTRecep");
  return {
    name: text(element, "RznSocRecep"),
    taxId: rut ? { scheme: "RUT", value: rut } : undefined,
    activity: text(element, "GiroRecep"),
    address: joinAddress([text(element, "DirRecep"), text(element, "CmnaRecep"), text(element, "CiudadRecep")]),
  };
}

function lines(document: XmlElement): Line[] {
  return all(document, "Detalle").map((detail) => ({
    code: text(detail, "CdgItem/VlrCodigo"),
    description: [text(detail, "NmbItem"), text(detail, "DscItem")].filter(Boolean).join("\n"),
    quantity: number(detail, "QtyItem"),
    unit: { name: text(detail, "UnmdItem") },
    unitPrice: number(detail, "PrcItem"),
    discount: number(detail, "DescuentoMonto") || undefined,
    amount: number(detail, "MontoItem"),
  }));
}

function totals(element: XmlElement | undefined, typeCode: string | undefined) {
  const rows: TotalRow[] = [];
  const taxes: TotalRow[] = [];
  const withheld: TotalRow[] = [];
  const push = (target: TotalRow[], row: Omit<TotalRow, "amount"> & { amount: number | undefined }) => {
    if (row.amount !== undefined && row.amount !== 0) target.push({ ...row, amount: row.amount });
  };
  const net = number(element, "MntNeto");
  const exempt = number(element, "MntExe");
  const vat = number(element, "IVA");
  const credit = number(element, "CredEC");
  const deposit = number(element, "GrntDep");
  const total = number(element, "MntTotal");

  if (vat !== undefined && (vat !== 0 || net)) taxes.push({ kind: "tax", name: "IVA", rate: number(element, "TasaIVA"), amount: vat });
  for (const tax of all(element, "ImptoReten")) {
    const code = text(tax, "TipoImp") ?? "";
    const known = chileTaxes[code];
    const row = { kind: known?.kind ?? "tax", name: known?.name ?? code, rate: number(tax, "TasaImp"), amount: number(tax, "MontoImp") };
    push(row.kind === "withholding" ? withheld : taxes, row);
  }

  const before = sum([net, exempt, deposit, ...taxes.map((row) => row.amount), -(credit ?? 0)]);
  const subtracted =
    withheld.length > 0 &&
    total !== undefined &&
    before !== undefined &&
    Math.abs(before - (sum(withheld.map((row) => row.amount)) ?? 0) - total) < 1;

  push(rows, { kind: "taxable", amount: net });
  push(rows, exportTypes.has(typeCode ?? "") ? { kind: "export", amount: exempt } : { kind: "exempt", name: "IVA", amount: exempt });
  rows.push(...taxes);
  push(rows, { kind: "charge", name: "Garantía por depósito de envases", amount: deposit });
  push(rows, { kind: "discount", name: "Crédito especial empresas constructoras", amount: credit });
  if (subtracted) rows.push(...withheld);
  if (total !== undefined) rows.push({ kind: "total", amount: total });
  if (!subtracted) rows.push(...withheld.map((row) => ({ ...row, after: true })));

  return {
    rows,
    summary: {
      subtotal: sum([net, exempt]),
      discount: credit || undefined,
      taxes: sum(taxes.map((row) => row.amount)),
      withheld: sum(withheld.map((row) => row.amount)),
      total,
    },
  };
}

function paymentTerms(idDoc: XmlElement | undefined): PaymentTerms {
  const form = text(idDoc, "FmaPago");
  return {
    form: form === "1" ? "cash" : form === "2" ? "credit" : form === "3" ? "free" : undefined,
    means: coded(text(idDoc, "MedioPago"), chilePaymentMeans),
    conditions: text(idDoc, "TermPagoGlosa"),
    pending: number(idDoc, "SaldoInsol"),
    installments: all(idDoc, "MntPagos").flatMap((payment) => {
      const amount = number(payment, "MntPago");
      return amount === undefined ? [] : [{ amount, due: text(payment, "FchPago") }];
    }),
  };
}

function references(document: XmlElement, note: boolean) {
  const found: Reference[] = [];
  let testing = false;
  for (const reference of all(document, "Referencia")) {
    const type = text(reference, "TpoDocRef");
    const id = text(reference, "FolioRef");
    const date = text(reference, "FchRef");
    const modifies = note && /^\d+$/.test(type ?? "") && Number(type) < 800;
    if (type === "SET") testing = true;
    else if (type === "801" && id) found.push({ kind: "order", id });
    else if ((type === "50" || type === "52") && id) found.push({ kind: "despatch", id });
    else if (modifies) found.push({ kind: "modifies", id, date, type: coded(type, chileDocumentNames) });
    else if (type) found.push({ kind: "document", id, date, type: { code: type, name: chileDocumentNames[type] } });
  }
  return { found, testing };
}

function reasonOf(document: XmlElement) {
  const reference = all(document, "Referencia").find(
    (entry) => text(entry, "TpoDocRef") !== "SET" && (text(entry, "CodRef") || text(entry, "RazonRef")),
  );
  if (!reference) return undefined;
  return { ...coded(text(reference, "CodRef"), chileReferenceReasons), text: text(reference, "RazonRef") };
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

function escaped(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function flatTed(element: XmlElement): string {
  const attributes = element.attributes.map((attribute) => ` ${attribute.local}="${escaped(attribute.value)}"`).join("");
  const children = elementsOf(element);
  const inside =
    children.length > 0
      ? children.map(flatTed).join("")
      : escaped(element.children.filter((node: XmlNode): node is string => typeof node === "string").join(""));
  return `<${element.local}${attributes}>${inside}</${element.local}>`;
}

type Resolution = Identifiers["resolution"];

function mapDocument(document: XmlElement, testing: boolean, resolution: Resolution): Invoice {
  const header = at(document, "Encabezado");
  const idDoc = at(header, "IdDoc");
  const amounts = at(header, "Totales");
  const typeCode = text(idDoc, "TipoDTE");
  const note = noteTypes.has(typeCode ?? "");
  const currency = text(amounts, "TpoMoneda");
  const { rows, summary } = totals(amounts, typeCode);
  const { found, testing: setReference } = references(document, note);
  const ted = at(document, "TED");
  return {
    country: "CL",
    type: chileDocumentTypes[typeCode ?? ""] ?? "other",
    typeCode,
    typeName: chileDocumentNames[typeCode ?? ""],
    number: text(idDoc, "Folio"),
    issued: text(idDoc, "FchEmis"),
    due: text(idDoc, "FchVenc"),
    currency: currency ? (chileCurrencies[currency] ?? currency) : "CLP",
    seller: issuer(at(header, "Emisor")),
    buyer: receiver(at(header, "Receptor")),
    lines: lines(document),
    totals: rows,
    summary,
    terms: paymentTerms(idDoc),
    payments: [],
    references: found,
    reason: note ? reasonOf(document) : undefined,
    notes: [],
    ids: {
      testing: testing || setReference ? true : undefined,
      ted: ted ? flatTed(ted) : undefined,
      resolution: ted ? resolution : undefined,
    },
  };
}

export function mapChile(root: XmlElement): Invoice[] {
  const cover = at(root, "SetDTE/Caratula");
  const number = text(cover, "NroResol");
  const testing = number === "0";
  const resolution = number ? { number, date: text(cover, "FchResol") } : undefined;
  const dtes = root.local === "DTE" ? [root] : all(root, "SetDTE/DTE");
  return dtes.flatMap((dte) => {
    const document = documentOf(dte);
    return document ? [mapDocument(document, testing, resolution)] : [];
  });
}
