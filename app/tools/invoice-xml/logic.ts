import { isColombia, isDianResponse, mapColombia, mapDianReceipt, unwrapAttached } from "./colombia";
import { isMexico, isOldCfdi, mapMexico } from "./mexico";
import type { Invoice, ReadResult } from "./model";
import { isPeru, mapPeru, mapSunatReceipt } from "./peru";
import { readSources } from "./source";
import { isUblDocument, text, ubl } from "./ubl";
import { parseXml, type XmlElement } from "./xml";

export type Entry = { name: string; container?: string; result: ReadResult };

function interpret(root: XmlElement): ReadResult {
  if (isMexico(root)) {
    return isOldCfdi(root) ? { kind: "problem", problem: "old" } : { kind: "invoice", invoice: mapMexico(root) };
  }
  if (root.ns === ubl.attached && root.local === "AttachedDocument") {
    const { inner, validation } = unwrapAttached(root);
    if (isUblDocument(inner) && isColombia(inner)) return { kind: "invoice", invoice: mapColombia(inner, validation) };
    return { kind: "problem", problem: "unknown" };
  }
  if (root.ns === ubl.response && root.local === "ApplicationResponse") {
    return { kind: "receipt", receipt: isDianResponse(root) ? mapDianReceipt(root) : mapSunatReceipt(root) };
  }
  if (isUblDocument(root)) {
    if (isColombia(root)) return { kind: "invoice", invoice: mapColombia(root) };
    if (text(root, "cbc:UBLVersionID") === "2.0") return { kind: "problem", problem: "old" };
    if (isPeru(root)) return { kind: "invoice", invoice: mapPeru(root) };
  }
  return { kind: "problem", problem: "unknown" };
}

export function readInvoiceXml(xml: string): ReadResult {
  let root: XmlElement;
  try {
    root = parseXml(xml.replace(/^\uFEFF?[ \t\r\n]+(?=<\?xml[ \t\r\n])/, ""));
  } catch {
    return { kind: "problem", problem: "broken" };
  }
  try {
    return interpret(root);
  } catch {
    return { kind: "problem", problem: "broken" };
  }
}

export function readInvoiceFile(name: string, bytes: Uint8Array): Entry[] {
  return readSources(name, bytes).map((source) => ({
    name: source.name,
    container: source.container,
    result: "text" in source ? readInvoiceXml(source.text) : { kind: "problem", problem: source.problem },
  }));
}

export function invoiceKey(invoice: Invoice) {
  return [invoice.country, invoice.typeCode, invoice.seller.taxId?.value, invoice.number, invoice.ids.uuid?.value, invoice.issued]
    .map((part) => part ?? "")
    .join("|");
}

export function repeatedInvoices(list: { id: string; invoice: Invoice }[]) {
  const kept = new Map<string, { id: string; invoice: Invoice }>();
  for (const entry of list) {
    const key = invoiceKey(entry.invoice);
    const current = kept.get(key);
    if (!current || (!current.invoice.ids.validation && entry.invoice.ids.validation)) kept.set(key, entry);
  }
  const keptIds = new Set([...kept.values()].map((entry) => entry.id));
  return new Set(list.filter((entry) => !keptIds.has(entry.id)).map((entry) => entry.id));
}
