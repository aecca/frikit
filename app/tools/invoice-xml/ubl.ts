import { attributeOf, child, elementsOf, textOf, type XmlElement } from "./xml";

export const ubl = {
  invoice: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
  credit: "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2",
  debit: "urn:oasis:names:specification:ubl:schema:xsd:DebitNote-2",
  response: "urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2",
  attached: "urn:oasis:names:specification:ubl:schema:xsd:AttachedDocument-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  ext: "urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2",
  sts: "dian:gov:co:facturaelectronica:Structures-2-1",
};

const prefixes: Record<string, string> = { cac: ubl.cac, cbc: ubl.cbc, ext: ubl.ext, sts: ubl.sts };

function steps(path: string) {
  return path.split("/").map((step) => {
    const [prefix, local] = step.split(":");
    return { ns: prefixes[prefix], local };
  });
}

export function at(element: XmlElement | undefined, path: string) {
  let current = element;
  for (const step of steps(path)) {
    current = child(current, step.ns, step.local);
    if (!current) return undefined;
  }
  return current;
}

export function all(element: XmlElement | undefined, path: string) {
  let current = element ? [element] : [];
  for (const step of steps(path)) {
    current = current.flatMap((node) => elementsOf(node).filter((next) => next.ns === step.ns && next.local === step.local));
  }
  return current;
}

export function text(element: XmlElement | undefined, path: string) {
  return textOf(at(element, path));
}

export function decimal(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

export function amount(element: XmlElement | undefined, path: string) {
  return decimal(text(element, path));
}

export function sum(values: (number | undefined)[]) {
  const present = values.filter((value): value is number => value !== undefined);
  if (present.length === 0) return undefined;
  return Math.round(present.reduce((total, value) => total + value, 0) * 1e6) / 1e6;
}

export function clean(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed && trimmed !== "-" ? trimmed : undefined;
}

export function timeOf(value: string | undefined) {
  return /^(\d{2}:\d{2}(?::\d{2})?)/.exec(value?.trim() ?? "")?.[1];
}

export function joinAddress(parts: (string | undefined)[]) {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    const value = clean(part);
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    kept.push(value);
  }
  return kept.length > 0 ? kept.join(", ") : undefined;
}

export function descriptionOf(item: XmlElement | undefined) {
  return elementsOf(item)
    .filter((node) => node.ns === ubl.cbc && node.local === "Description")
    .map(textOf)
    .filter(Boolean)
    .join("\n");
}

export function lineElements(root: XmlElement) {
  const local = root.local === "CreditNote" ? "CreditNoteLine" : root.local === "DebitNote" ? "DebitNoteLine" : "InvoiceLine";
  const quantity =
    root.local === "CreditNote" ? "CreditedQuantity" : root.local === "DebitNote" ? "DebitedQuantity" : "InvoicedQuantity";
  return elementsOf(root)
    .filter((node) => node.ns === ubl.cac && node.local === local)
    .map((line) => ({ line, quantity: child(line, ubl.cbc, quantity) }));
}

export function monetaryTotal(root: XmlElement) {
  return at(root, "cac:LegalMonetaryTotal") ?? at(root, "cac:RequestedMonetaryTotal");
}

export function isUblDocument(root: XmlElement) {
  return (
    (root.ns === ubl.invoice && root.local === "Invoice") ||
    (root.ns === ubl.credit && root.local === "CreditNote") ||
    (root.ns === ubl.debit && root.local === "DebitNote")
  );
}

export function allowanceCharges(element: XmlElement | undefined) {
  return all(element, "cac:AllowanceCharge").map((entry) => ({
    charge: text(entry, "cbc:ChargeIndicator").toLowerCase() === "true",
    code: text(entry, "cbc:AllowanceChargeReasonCode"),
    amount: amount(entry, "cbc:Amount"),
  }));
}

export { attributeOf, textOf };
