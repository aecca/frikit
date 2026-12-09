import {
  coded,
  ecuadorDocumentNames,
  ecuadorDocumentTypes,
  ecuadorIdentity,
  ecuadorPaymentMeans,
  ecuadorTaxes,
  ecuadorVatRates,
} from "./catalogs";
import type { Identifiers, Invoice, Line, Party, PaymentTerms, Reference, TotalRow } from "./model";
import { clean, decimal, joinAddress, sum } from "./ubl";
import {
  attributeOf,
  child,
  childAt,
  childrenAt,
  childrenOf,
  descendant,
  elementsOf,
  parseXml,
  textOf,
  type XmlElement,
} from "./xml";

const at = (element: XmlElement | undefined, path: string) => childAt(element, "", path);
const all = (element: XmlElement | undefined, path: string) => childrenAt(element, "", path);
const text = (element: XmlElement | undefined, path: string) => clean(textOf(at(element, path)));
const number = (element: XmlElement | undefined, path: string) => decimal(textOf(at(element, path)));

const layouts: Record<string, { info: string; code: string }> = {
  factura: { info: "infoFactura", code: "01" },
  notaCredito: { info: "infoNotaCredito", code: "04" },
  notaDebito: { info: "infoNotaDebito", code: "05" },
};

function isComprobante(element: XmlElement | undefined): element is XmlElement {
  return element !== undefined && element.ns === "" && child(element, "", "infoTributaria") !== undefined;
}

function authorizationOf(root: XmlElement) {
  if (root.ns === "" && root.local === "autorizacion") return child(root, "", "comprobante") ? root : undefined;
  const list = root.ns === "" && root.local === "autorizaciones" ? root : descendant(root, "", "autorizaciones");
  const entries = childrenOf(list, "", "autorizacion").filter((entry) => child(entry, "", "comprobante"));
  return entries.find((entry) => text(entry, "estado") === "AUTORIZADO") ?? entries.at(-1);
}

export function sriDocument(root: XmlElement) {
  if (isComprobante(root)) return { document: root };
  const authorization = authorizationOf(root);
  if (!authorization) return undefined;
  const holder = child(authorization, "", "comprobante");
  const nested = elementsOf(holder).find(isComprobante);
  const inner = textOf(holder);
  const document = nested ?? (inner ? parseXml(inner) : undefined);
  return { document: isComprobante(document) ? document : undefined, authorization };
}

function isoDate(value: string | undefined) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value ?? "");
  return match ? `${match[3]}-${match[2]}-${match[1]}` : undefined;
}

function moment(value: string | undefined) {
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2})?))?/.exec(value ?? "");
  if (iso) return { date: iso[1], time: iso[2] };
  const local = /^(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/.exec(value ?? "");
  return { date: isoDate(local?.[1]), time: local?.[2] };
}

function seller(info: XmlElement | undefined, details: XmlElement | undefined): Party {
  const ruc = text(info, "ruc");
  const name = text(info, "razonSocial");
  const tradeName = text(info, "nombreComercial");
  const rimpe = text(info, "contribuyenteRimpe");
  return {
    name,
    tradeName: tradeName && tradeName.toLowerCase() !== name?.toLowerCase() ? tradeName : undefined,
    taxId: ruc ? { scheme: "RUC", value: ruc } : undefined,
    address: joinAddress([text(details, "dirEstablecimiento") ?? text(info, "dirMatriz")]),
    regime: rimpe ? { code: rimpe } : undefined,
  };
}

function buyer(details: XmlElement | undefined): Party {
  const id = text(details, "identificacionComprador");
  const scheme = text(details, "tipoIdentificacionComprador");
  return {
    name: text(details, "razonSocialComprador"),
    taxId: id ? { scheme: scheme ? (ecuadorIdentity[scheme] ?? scheme) : undefined, value: id } : undefined,
    address: text(details, "direccionComprador"),
  };
}

function lines(document: XmlElement): Line[] {
  if (document.local === "notaDebito") {
    return all(document, "motivos/motivo").map((reason) => ({ description: text(reason, "razon") ?? "", amount: number(reason, "valor") }));
  }
  return all(document, "detalles/detalle").map((detail) => ({
    code: text(detail, "codigoPrincipal") ?? text(detail, "codigoInterno"),
    description: text(detail, "descripcion") ?? "",
    quantity: number(detail, "cantidad"),
    unit: { name: text(detail, "unidadMedida") },
    unitPrice: number(detail, "precioUnitario"),
    discount: number(detail, "descuento") || undefined,
    amount: number(detail, "precioTotalSinImpuesto"),
  }));
}

function totals(details: XmlElement | undefined) {
  const entries = [...all(details, "totalConImpuestos/totalImpuesto"), ...all(details, "impuestos/impuesto")].map((entry) => ({
    code: text(entry, "codigo") ?? "",
    rate: ecuadorVatRates[text(entry, "codigoPorcentaje") ?? ""] ?? number(entry, "tarifa"),
    base: number(entry, "baseImponible"),
    value: number(entry, "valor"),
  }));
  const rows: TotalRow[] = [];
  const taxes: TotalRow[] = [];
  const after: TotalRow[] = [];
  const push = (target: TotalRow[], row: Omit<TotalRow, "amount"> & { amount: number | undefined }) => {
    if (row.amount !== undefined && row.amount !== 0) target.push({ ...row, amount: row.amount });
  };
  const subtotal = number(details, "totalSinImpuestos");
  const discount = number(details, "totalDescuento");
  const total = number(details, "importeTotal") ?? number(details, "valorModificacion") ?? number(details, "valorTotal");

  for (const entry of entries) {
    if (entry.code !== "2") {
      push(taxes, { kind: "tax", name: ecuadorTaxes[entry.code] ?? entry.code, amount: entry.value });
    } else if (entry.rate === "unaffected") {
      push(rows, { kind: "unaffected", amount: entry.base });
    } else if (entry.rate === "exempt") {
      push(rows, { kind: "exempt", name: "IVA", amount: entry.base });
    } else {
      push(rows, { kind: "taxable", rate: entry.rate, amount: entry.base });
      push(taxes, { kind: "tax", name: "IVA", rate: entry.rate, amount: entry.value });
    }
  }
  if (rows.length === 0) push(rows, { kind: "subtotal", amount: subtotal });
  push(rows, { kind: "discount", amount: discount });
  rows.push(...taxes);
  push(rows, { kind: "tip", amount: number(details, "propina") });
  if (total !== undefined) rows.push({ kind: "total", amount: total });
  push(after, { kind: "withholding", name: "IVA", amount: number(details, "valorRetIva"), after: true });
  push(after, { kind: "withholding", name: "Renta", amount: number(details, "valorRetRenta"), after: true });

  return {
    rows: [...rows, ...after],
    summary: {
      subtotal,
      discount: discount || undefined,
      taxes: sum(taxes.map((row) => row.amount)),
      withheld: sum(after.map((row) => row.amount)),
      total,
    },
  };
}

function paymentTerms(details: XmlElement | undefined): PaymentTerms {
  const [first] = all(details, "pagos/pago");
  const term = [text(first, "plazo"), text(first, "unidadTiempo")].filter(Boolean).join(" ");
  return {
    means: coded(text(first, "formaPago"), ecuadorPaymentMeans),
    conditions: text(first, "plazo") ? term : undefined,
    installments: [],
  };
}

function references(details: XmlElement | undefined): Reference[] {
  const found: Reference[] = [];
  const modified = text(details, "numDocModificado");
  if (modified) {
    found.push({
      kind: "modifies",
      id: modified,
      date: isoDate(text(details, "fechaEmisionDocSustento")),
      type: coded(text(details, "codDocModificado"), ecuadorDocumentNames),
    });
  }
  const despatch = text(details, "guiaRemision");
  if (despatch) found.push({ kind: "despatch", id: despatch });
  return found;
}

function identifiers(info: XmlElement | undefined, authorization: XmlElement | undefined): Identifiers {
  const key = text(info, "claveAcceso");
  const authorized = text(authorization, "numeroAutorizacion");
  const state = text(authorization, "estado");
  const stamp = moment(text(authorization, "fechaAutorizacion"));
  const outcome = state === "AUTORIZADO" ? "validated" : state === "NO AUTORIZADO" || state === "RECHAZADO" ? "rejected" : undefined;
  const testing = text(info, "ambiente") === "1" || text(authorization, "ambiente") === "PRUEBAS";
  return {
    accessKey: key,
    authorization: authorized && authorized !== key ? authorized : undefined,
    validation: outcome ? { status: outcome, date: stamp.date, time: stamp.time } : undefined,
    testing: testing ? true : undefined,
    emission: text(info, "tipoEmision"),
  };
}

export function mapEcuador(document: XmlElement, authorization?: XmlElement): Invoice | undefined {
  const layout = layouts[document.local];
  const info = at(document, "infoTributaria");
  const typeCode = text(info, "codDoc") ?? layout?.code;
  const type = ecuadorDocumentTypes[typeCode ?? ""];
  if (!layout || !type) return undefined;
  const details = at(document, layout.info);
  const currency = text(details, "moneda");
  const { rows, summary } = totals(details);
  return {
    country: "EC",
    type,
    typeCode,
    number: [text(info, "estab"), text(info, "ptoEmi"), text(info, "secuencial")].filter(Boolean).join("-") || undefined,
    issued: isoDate(text(details, "fechaEmision")),
    currency: !currency || /^d[oó]lar/i.test(currency) ? "USD" : currency,
    seller: seller(info, details),
    buyer: buyer(details),
    lines: lines(document),
    totals: rows,
    summary,
    terms: paymentTerms(details),
    payments: [],
    references: references(details),
    reason: document.local === "notaCredito" && text(details, "motivo") ? { text: text(details, "motivo") } : undefined,
    notes: all(document, "infoAdicional/campoAdicional").flatMap((entry) => {
      const value = clean(textOf(entry));
      if (!value) return [];
      const name = clean(attributeOf(entry, "nombre"));
      return [name ? `${name}: ${value}` : value];
    }),
    ids: identifiers(info, authorization),
  };
}
