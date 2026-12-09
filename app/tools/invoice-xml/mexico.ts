import {
  coded,
  mexicoDocumentTypes,
  mexicoPaymentMeans,
  mexicoPaymentMethods,
  mexicoRegimes,
  mexicoRelations,
  mexicoTaxes,
  mexicoUses,
} from "./catalogs";
import type { Identifiers, Invoice, Line, PaymentRecord, Reference, TotalRow } from "./model";
import { satQrText, satQuery, satTotal } from "./qr";
import { clean, decimal, sum } from "./ubl";
import { attributeOf, child, childrenOf, type XmlElement } from "./xml";

export const cfdi = {
  v4: "http://www.sat.gob.mx/cfd/4",
  v3: "http://www.sat.gob.mx/cfd/3",
  stamp: "http://www.sat.gob.mx/TimbreFiscalDigital",
  payments20: "http://www.sat.gob.mx/Pagos20",
  payments10: "http://www.sat.gob.mx/Pagos",
  local: "http://www.sat.gob.mx/implocal",
};

export function isMexico(root: XmlElement) {
  return root.local === "Comprobante" && (root.ns === cfdi.v4 || root.ns === cfdi.v3);
}

export function isOldCfdi(root: XmlElement) {
  return root.ns === cfdi.v3 && attributeOf(root, "Version") !== "3.3";
}

function value(element: XmlElement | undefined, name: string) {
  return clean(attributeOf(element, name));
}

function number(element: XmlElement | undefined, name: string) {
  return decimal(attributeOf(element, name));
}

function percent(text: string | undefined) {
  const rate = decimal(text);
  return rate === undefined ? undefined : Math.round(rate * 1e8) / 1e6;
}

function splitDate(text: string | undefined) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2})?))?/.exec(text?.trim() ?? "");
  return { date: match?.[1], time: match?.[2] };
}

function complements(root: XmlElement) {
  return childrenOf(root, root.ns, "Complemento");
}

function lines(root: XmlElement): Line[] {
  const concepts = childrenOf(child(root, root.ns, "Conceptos"), root.ns, "Concepto");
  return concepts.map((concept) => ({
    code: value(concept, "NoIdentificacion"),
    description: attributeOf(concept, "Descripcion")?.trim() ?? "",
    quantity: number(concept, "Cantidad"),
    unit: { code: value(concept, "ClaveUnidad"), name: value(concept, "Unidad") },
    unitPrice: number(concept, "ValorUnitario"),
    discount: number(concept, "Descuento"),
    amount: number(concept, "Importe"),
  }));
}

function localTaxes(root: XmlElement) {
  const transfers: TotalRow[] = [];
  const withholdings: TotalRow[] = [];
  for (const local of complements(root).flatMap((complement) => childrenOf(complement, cfdi.local, "ImpuestosLocales"))) {
    for (const transfer of childrenOf(local, cfdi.local, "TrasladosLocales")) {
      const amount = number(transfer, "Importe");
      if (amount !== undefined) {
        transfers.push({ kind: "tax", name: value(transfer, "ImpLocTrasladado"), rate: number(transfer, "TasadeTraslado"), amount });
      }
    }
    for (const withholding of childrenOf(local, cfdi.local, "RetencionesLocales")) {
      const amount = number(withholding, "Importe");
      if (amount !== undefined) {
        withholdings.push({ kind: "withholding", name: value(withholding, "ImpLocRetenido"), rate: number(withholding, "TasadeRetencion"), amount });
      }
    }
  }
  return { transfers, withholdings };
}

function totals(root: XmlElement) {
  const taxes = child(root, root.ns, "Impuestos");
  const local = localTaxes(root);
  const rows: TotalRow[] = [];
  const subtotal = number(root, "SubTotal");
  const discount = number(root, "Descuento");
  if (subtotal !== undefined) rows.push({ kind: "subtotal", amount: subtotal });
  if (discount) rows.push({ kind: "discount", amount: discount });
  for (const transfer of childrenOf(child(taxes, root.ns, "Traslados"), root.ns, "Traslado")) {
    const tax = attributeOf(transfer, "Impuesto") ?? "";
    const name = mexicoTaxes[tax] ?? tax;
    const factor = attributeOf(transfer, "TipoFactor");
    if (factor === "Exento") {
      const base = number(transfer, "Base");
      if (base !== undefined) rows.push({ kind: "exempt", name, amount: base });
      continue;
    }
    const amount = number(transfer, "Importe");
    if (amount === undefined) continue;
    rows.push({ kind: "tax", name, rate: factor === "Tasa" ? percent(attributeOf(transfer, "TasaOCuota")) : undefined, amount });
  }
  rows.push(...local.transfers);
  for (const withholding of childrenOf(child(taxes, root.ns, "Retenciones"), root.ns, "Retencion")) {
    const tax = attributeOf(withholding, "Impuesto") ?? "";
    const amount = number(withholding, "Importe");
    if (amount !== undefined) rows.push({ kind: "withholding", name: mexicoTaxes[tax] ?? tax, amount });
  }
  rows.push(...local.withholdings);
  const total = number(root, "Total");
  if (total !== undefined) rows.push({ kind: "total", amount: total });
  return {
    rows,
    summary: {
      subtotal,
      discount,
      taxes: sum(rows.filter((row) => row.kind === "tax").map((row) => row.amount)),
      withheld: sum(rows.filter((row) => row.kind === "withholding").map((row) => row.amount)),
      total,
    },
  };
}

function payments(root: XmlElement) {
  for (const complement of complements(root)) {
    const ns = child(complement, cfdi.payments20, "Pagos") ? cfdi.payments20 : cfdi.payments10;
    const node = child(complement, ns, "Pagos");
    if (!node) continue;
    const records: PaymentRecord[] = childrenOf(node, ns, "Pago").map((payment) => {
      const when = splitDate(attributeOf(payment, "FechaPago"));
      const rate = number(payment, "TipoCambioP");
      return {
        date: when.date,
        time: when.time,
        means: coded(value(payment, "FormaDePagoP"), mexicoPaymentMeans),
        currency: value(payment, "MonedaP"),
        exchangeRate: rate !== undefined && rate !== 1 ? rate : undefined,
        amount: number(payment, "Monto"),
        operation: value(payment, "NumOperacion"),
        documents: childrenOf(payment, ns, "DoctoRelacionado").map((document) => ({
          uuid: value(document, "IdDocumento") ?? "",
          series: value(document, "Serie"),
          folio: value(document, "Folio"),
          currency: value(document, "MonedaDR"),
          installment: number(document, "NumParcialidad"),
          previousBalance: number(document, "ImpSaldoAnt"),
          paid: number(document, "ImpPagado"),
          balance: number(document, "ImpSaldoInsoluto"),
        })),
      };
    });
    const declared = number(child(node, ns, "Totales"), "MontoTotalPagos");
    const currencies = new Set(records.map((record) => record.currency));
    if (declared !== undefined) return { records, total: declared, currency: "MXN" };
    if (currencies.size === 1) {
      return { records, total: sum(records.map((record) => record.amount)), currency: records[0]?.currency };
    }
    return { records, total: undefined, currency: undefined };
  }
  return undefined;
}

function references(root: XmlElement, version4: boolean): Reference[] {
  return childrenOf(root, root.ns, "CfdiRelacionados").flatMap((group) => {
    const relation = value(group, "TipoRelacion");
    return childrenOf(group, root.ns, "CfdiRelacionado").flatMap((related): Reference[] => {
      const uuid = value(related, "UUID");
      return uuid ? [{ kind: "related", uuid, relation: coded(relation, version4 ? mexicoRelations : {}) }] : [];
    });
  });
}

function spaced(text: string) {
  return text.replace(/[ \t\r\n]+/g, " ").replace(/^ | $/g, "");
}

export function stampChain(stamp: XmlElement | undefined) {
  if (!stamp) return undefined;
  const required = (name: string) => spaced(attributeOf(stamp, name) ?? "");
  if (attributeOf(stamp, "version") === "1.0") {
    return `||${["version", "UUID", "FechaTimbrado", "selloCFD", "noCertificadoSAT"].map(required).join("|")}||`;
  }
  const legend = attributeOf(stamp, "Leyenda");
  const parts = [
    required("Version"),
    required("UUID"),
    required("FechaTimbrado"),
    required("RfcProvCertif"),
    ...(legend === undefined ? [] : [spaced(legend)]),
    required("SelloCFD"),
    required("NoCertificadoSAT"),
  ];
  return `||${parts.join("|")}||`;
}

function stampIds(root: XmlElement, stamp: XmlElement | undefined, issuer: string | undefined, receiver: string | undefined): Identifiers {
  const stamped = splitDate(attributeOf(stamp, "FechaTimbrado"));
  const uuid = value(stamp, "UUID");
  const seal = attributeOf(root, "Sello")?.trim();
  const sat = satQuery({ uuid, issuer, receiver, total: satTotal(attributeOf(root, "Total")), seal: seal?.slice(-8) });
  return {
    uuid: uuid ? { label: "UUID", value: uuid } : undefined,
    stamped: stamped.date ? { date: stamped.date, time: stamped.time } : undefined,
    issuerCertificate: value(root, "NoCertificado"),
    authorityCertificate: value(stamp, "NoCertificadoSAT") ?? value(stamp, "noCertificadoSAT"),
    certifier: value(stamp, "RfcProvCertif"),
    qr: sat ? satQrText(sat) : undefined,
    sat,
    seals: stamp
      ? { issuer: seal || undefined, authority: value(stamp, "SelloSAT") ?? value(stamp, "selloSAT"), chain: stampChain(stamp) }
      : undefined,
  };
}

export function mapMexico(root: XmlElement): Invoice {
  const version4 = root.ns === cfdi.v4;
  const typeCode = value(root, "TipoDeComprobante");
  const type = (typeCode && mexicoDocumentTypes[typeCode]) || "other";
  const issuer = child(root, root.ns, "Emisor");
  const receiver = child(root, root.ns, "Receptor");
  const when = splitDate(attributeOf(root, "Fecha"));
  const stamp = complements(root)
    .map((complement) => child(complement, cfdi.stamp, "TimbreFiscalDigital"))
    .find((node) => node !== undefined);
  const paid = type === "payment" ? payments(root) : undefined;
  const { rows, summary } = totals(root);
  const currency = value(root, "Moneda") ?? "MXN";
  const rate = number(root, "TipoCambio");
  const series = value(root, "Serie");
  const folio = value(root, "Folio");
  const rfc = (element: XmlElement | undefined) => {
    const id = value(element, "Rfc");
    return id ? { scheme: "RFC", value: id } : undefined;
  };
  return {
    country: "MX",
    type,
    typeCode,
    number: [series, folio].filter(Boolean).join("-") || undefined,
    issued: when.date,
    time: when.time,
    currency: paid?.currency ?? currency,
    exchangeRate: rate !== undefined && rate !== 1 ? rate : undefined,
    place: value(root, "LugarExpedicion"),
    use: coded(value(receiver, "UsoCFDI"), mexicoUses),
    seller: {
      name: value(issuer, "Nombre"),
      taxId: rfc(issuer),
      regime: coded(value(issuer, "RegimenFiscal"), mexicoRegimes),
    },
    buyer: {
      name: value(receiver, "Nombre"),
      taxId: rfc(receiver),
      postalCode: value(receiver, "DomicilioFiscalReceptor"),
      regime: coded(value(receiver, "RegimenFiscalReceptor"), mexicoRegimes),
    },
    lines: type === "payment" ? [] : lines(root),
    totals: type === "payment" ? [] : rows,
    summary: type === "payment" ? { total: paid?.total } : summary,
    terms: {
      means: coded(value(root, "FormaPago"), mexicoPaymentMeans),
      method: coded(value(root, "MetodoPago"), mexicoPaymentMethods),
      conditions: value(root, "CondicionesDePago"),
      installments: [],
    },
    payments: paid?.records ?? [],
    paidTotal: paid?.total,
    references: references(root, version4),
    notes: [],
    ids: stampIds(root, stamp, value(issuer, "Rfc"), value(receiver, "Rfc")),
  };
}
