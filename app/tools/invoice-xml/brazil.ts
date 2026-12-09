import { brazilOperations, brazilPaymentMeans, brazilPurposes, brazilRegimes, coded } from "./catalogs";
import type { Danfe, DanfeAddress, DanfeParty, Identifiers, Invoice, Line, Party, PaymentTerms, Reference, TotalRow } from "./model";
import { clean, decimal, joinAddress, sum } from "./ubl";
import { attributeOf, child, childAt, childrenAt, elementsOf, textOf, type XmlElement } from "./xml";

export const nfe = "http://www.portalfiscal.inf.br/nfe";

const at = (element: XmlElement | undefined, path: string) => childAt(element, nfe, path);
const all = (element: XmlElement | undefined, path: string) => childrenAt(element, nfe, path);
const text = (element: XmlElement | undefined, path: string) => clean(textOf(at(element, path)));
const number = (element: XmlElement | undefined, path: string) => decimal(textOf(at(element, path)));

const authorized = new Set(["100", "120", "150"]);
const denied = new Set(["110", "301", "302", "303"]);

function documentOf(root: XmlElement) {
  if (root.ns === nfe && root.local === "NFe") return root;
  return root.ns === nfe && root.local === "nfeProc" ? child(root, nfe, "NFe") : undefined;
}

export function isBrazil(root: XmlElement) {
  return at(documentOf(root), "infNFe") !== undefined;
}

export function isOldNfe(root: XmlElement) {
  return attributeOf(at(documentOf(root), "infNFe"), "versao") !== "4.00";
}

function moment(value: string | undefined) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2})?))?/.exec(value ?? "");
  return { date: match?.[1], time: match?.[2] };
}

function shaped(value: string | undefined, pattern: RegExp, layout: string) {
  return value && pattern.test(value) ? value.replace(pattern, layout) : value;
}

function party(element: XmlElement | undefined, addressName: string): Party {
  const cnpj = text(element, "CNPJ");
  const cpf = text(element, "CPF");
  const foreign = text(element, "idEstrangeiro");
  const address = at(element, addressName);
  const name = text(element, "xNome");
  const tradeName = text(element, "xFant");
  return {
    name,
    tradeName: tradeName && tradeName.toLowerCase() !== name?.toLowerCase() ? tradeName : undefined,
    taxId: cnpj
      ? { scheme: "CNPJ", value: shaped(cnpj, /^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/, "$1.$2.$3/$4-$5") ?? cnpj }
      : cpf
        ? { scheme: "CPF", value: shaped(cpf, /^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") ?? cpf }
        : foreign
          ? { value: foreign }
          : undefined,
    stateRegistration: text(element, "IE"),
    address: joinAddress([
      text(address, "xLgr"),
      text(address, "nro"),
      text(address, "xCpl"),
      text(address, "xBairro"),
      text(address, "xMun"),
      text(address, "UF"),
    ]),
    postalCode: shaped(text(address, "CEP"), /^(\d{5})(\d{3})$/, "$1-$2"),
    regime: coded(text(element, "CRT"), brazilRegimes),
  };
}

function singleRate(values: (number | undefined)[]) {
  const found = new Set(values.filter((value): value is number => value !== undefined));
  return found.size === 1 ? [...found][0] : undefined;
}

function lines(info: XmlElement | undefined) {
  const icmsRates: (number | undefined)[] = [];
  const ipiRates: (number | undefined)[] = [];
  const items: Line[] = all(info, "det").map((detail) => {
    const product = at(detail, "prod");
    const icms = elementsOf(at(detail, "imposto/ICMS"))[0];
    if (number(icms, "vICMS")) icmsRates.push(number(icms, "pICMS"));
    const ipi = at(detail, "imposto/IPI/IPITrib");
    if (number(ipi, "vIPI")) ipiRates.push(number(ipi, "pIPI"));
    return {
      code: text(product, "cProd"),
      description: [text(product, "xProd"), text(detail, "infAdProd")].filter(Boolean).join("\n"),
      quantity: number(product, "qCom"),
      unit: { name: text(product, "uCom") },
      unitPrice: number(product, "vUnCom"),
      discount: number(product, "vDesc") || undefined,
      amount: number(product, "vProd"),
    };
  });
  return { items, icmsRate: singleRate(icmsRates), ipiRate: singleRate(ipiRates) };
}

function totals(info: XmlElement | undefined, icmsRate: number | undefined, ipiRate: number | undefined) {
  const goods = at(info, "total/ICMSTot");
  const services = at(info, "total/ISSQNtot");
  const retained = at(info, "total/retTrib");
  const value = (name: string) => number(goods, name);
  const rows: TotalRow[] = [];
  const added: TotalRow[] = [];
  const after: TotalRow[] = [];
  const withheld: TotalRow[] = [];
  const push = (target: TotalRow[], row: Omit<TotalRow, "amount"> & { amount: number | undefined }) => {
    if (row.amount !== undefined && row.amount !== 0) target.push({ ...row, amount: row.amount });
  };

  push(added, { kind: "tax", name: "ICMS ST", amount: value("vST") });
  push(added, { kind: "tax", name: "FCP ST", amount: value("vFCPST") });
  push(added, { kind: "tax", name: "ICMS monofásico", amount: value("vICMSMonoReten") });
  push(added, { kind: "tax", name: "II", amount: value("vII") });
  push(added, { kind: "tax", name: "IPI", rate: ipiRate, amount: value("vIPI") });
  push(added, { kind: "tax", name: "IPI devolvido", amount: value("vIPIDevol") });

  const products = value("vProd");
  const servicesAmount = number(services, "vServ");
  const total = value("vNF");
  const waived = value("vICMSDeson");
  const expected = sum([
    products,
    servicesAmount,
    value("vFrete"),
    value("vSeg"),
    value("vOutro"),
    ...added.map((row) => row.amount),
    -(value("vDesc") ?? 0),
  ]);
  const waivedFromTotal =
    waived !== undefined && waived !== 0 && expected !== undefined && total !== undefined && Math.abs(expected - waived - total) < 0.005;

  if (products !== undefined) rows.push({ kind: "subtotal", amount: products });
  push(rows, { kind: "services", amount: servicesAmount });
  push(rows, { kind: "discount", amount: value("vDesc") });
  if (waivedFromTotal) push(rows, { kind: "discount", name: "ICMS desonerado", amount: waived });
  push(rows, { kind: "freight", amount: value("vFrete") });
  push(rows, { kind: "insurance", amount: value("vSeg") });
  push(rows, { kind: "charge", amount: value("vOutro") });
  rows.push(...added);
  if (total !== undefined) rows.push({ kind: "total", amount: total });

  push(after, { kind: "included", name: "ICMS", rate: icmsRate, amount: value("vICMS"), after: true });
  push(after, { kind: "included", name: "FCP", amount: value("vFCP"), after: true });
  if (!waivedFromTotal) push(after, { kind: "tax", name: "ICMS desonerado", amount: waived, after: true });
  push(after, { kind: "included", name: "PIS", amount: value("vPIS"), after: true });
  push(after, { kind: "included", name: "COFINS", amount: value("vCOFINS"), after: true });
  push(after, { kind: "included", name: "ISS", amount: number(services, "vISS"), after: true });
  push(withheld, { kind: "withholding", name: "PIS", amount: number(retained, "vRetPIS"), after: true });
  push(withheld, { kind: "withholding", name: "COFINS", amount: number(retained, "vRetCOFINS"), after: true });
  push(withheld, { kind: "withholding", name: "CSLL", amount: number(retained, "vRetCSLL"), after: true });
  push(withheld, { kind: "withholding", name: "IRRF", amount: number(retained, "vIRRF"), after: true });
  push(withheld, { kind: "withholding", name: "Previdência Social", amount: number(retained, "vRetPrev"), after: true });
  push(withheld, { kind: "withholding", name: "ISS", amount: number(services, "vISSRet"), after: true });

  return {
    rows: [...rows, ...after, ...withheld],
    summary: {
      subtotal: sum([products, servicesAmount]),
      discount: sum([value("vDesc"), waivedFromTotal ? waived : undefined]),
      taxes: sum(added.map((row) => row.amount)),
      withheld: sum(withheld.map((row) => row.amount)),
      total,
    },
  };
}

function paymentTerms(info: XmlElement | undefined): PaymentTerms {
  const [first] = all(info, "pag/detPag");
  const form = text(first, "indPag");
  return {
    form: form === "0" ? "cash" : form === "1" ? "credit" : undefined,
    means: coded(text(first, "tPag"), brazilPaymentMeans),
    installments: all(info, "cobr/dup").flatMap((duplicate) => {
      const amount = number(duplicate, "vDup");
      return amount === undefined ? [] : [{ amount, due: text(duplicate, "dVenc") }];
    }),
  };
}

function references(ide: XmlElement | undefined): Reference[] {
  return all(ide, "NFref").flatMap((reference): Reference[] => {
    const key = text(reference, "refNFe");
    return key ? [{ kind: "related", uuid: key }] : [];
  });
}

function identifiers(root: XmlElement, info: XmlElement | undefined, ide: XmlElement | undefined): Identifiers {
  const protocol = root.local === "nfeProc" ? at(root, "protNFe/infProt") : undefined;
  const status = text(protocol, "cStat") ?? "";
  const received = moment(text(protocol, "dhRecbto"));
  const outcome = authorized.has(status) ? "validated" : denied.has(status) ? "rejected" : undefined;
  return {
    accessKey: text(protocol, "chNFe") ?? clean(attributeOf(info, "Id")?.replace(/^NFe/, "")),
    authorization: text(protocol, "nProt"),
    validation: outcome ? { status: outcome, date: received.date, time: received.time } : undefined,
    testing: text(ide, "tpAmb") === "2" ? true : undefined,
  };
}

function document(element: XmlElement | undefined) {
  const cnpj = text(element, "CNPJ");
  const cpf = text(element, "CPF");
  if (cnpj) return shaped(cnpj, /^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return cpf ? shaped(cpf, /^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : undefined;
}

function phone(value: string | undefined) {
  return shaped(shaped(value, /^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3"), /^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
}

function addressOf(element: XmlElement | undefined): DanfeAddress {
  return {
    street: joinAddress([text(element, "xLgr"), text(element, "nro"), text(element, "xCpl")]),
    district: text(element, "xBairro"),
    city: text(element, "xMun"),
    state: text(element, "UF"),
    postalCode: shaped(text(element, "CEP"), /^(\d{5})(\d{3})$/, "$1-$2"),
    phone: phone(text(element, "fone")),
  };
}

function danfeParty(element: XmlElement | undefined, addressName: string): DanfeParty {
  return {
    name: text(element, "xNome"),
    taxId: document(element) ?? text(element, "idEstrangeiro"),
    stateRegistration: text(element, "IE"),
    address: addressOf(at(element, addressName)),
  };
}

function danfeItems(info: XmlElement | undefined) {
  return all(info, "det").map((detail) => {
    const product = at(detail, "prod");
    const icms = elementsOf(at(detail, "imposto/ICMS"))[0];
    const ipi = at(detail, "imposto/IPI/IPITrib");
    const origin = text(icms, "orig") ?? "";
    const situation = text(icms, "CST") ?? text(icms, "CSOSN");
    return {
      code: text(product, "cProd"),
      description: text(product, "xProd") ?? "",
      extra: text(detail, "infAdProd"),
      ncm: text(product, "NCM"),
      cst: situation ? `${origin}${situation}` : undefined,
      cfop: text(product, "CFOP"),
      unit: text(product, "uCom"),
      quantity: number(product, "qCom"),
      unitPrice: number(product, "vUnCom"),
      discount: number(product, "vDesc"),
      total: number(product, "vProd"),
      icmsBase: number(icms, "vBC"),
      icms: number(icms, "vICMS"),
      icmsRate: number(icms, "pICMS"),
      icmsStBase: number(icms, "vBCST"),
      icmsSt: number(icms, "vICMSST"),
      ipi: number(ipi, "vIPI"),
      ipiRate: number(ipi, "pIPI"),
    };
  });
}

function danfeOf(root: XmlElement, info: XmlElement | undefined, ide: XmlElement | undefined, ids: Identifiers): Danfe | undefined {
  const model = text(ide, "mod");
  const key = ids.accessKey;
  if ((model !== "55" && model !== "65") || !key || !/^\d{44}$/.test(key)) return undefined;
  const protocol = root.local === "nfeProc" ? at(root, "protNFe/infProt") : undefined;
  const received = moment(text(protocol, "dhRecbto"));
  const authorization = text(protocol, "nProt");
  const emitter = at(info, "emit");
  const recipient = at(info, "dest");
  const goods = at(info, "total/ICMSTot");
  const services = at(info, "total/ISSQNtot");
  const transport = at(info, "transp");
  const carrier = at(transport, "transporta");
  const vehicle = at(transport, "veicTransp");
  const bill = at(info, "cobr/fat");
  const supplement = at(documentOf(root), "infNFeSupl");
  return {
    model,
    key,
    operation: text(ide, "tpNF"),
    emission: text(ide, "tpEmis"),
    issued: moment(text(ide, "dhEmi")),
    moved: moment(text(ide, "dhSaiEnt")),
    protocol: authorization ? { number: authorization, date: received.date, time: received.time } : undefined,
    issuer: {
      ...danfeParty(emitter, "enderEmit"),
      stStateRegistration: text(emitter, "IEST"),
    },
    recipient: { ...danfeParty(recipient, "enderDest"), foreign: text(recipient, "idEstrangeiro") !== undefined },
    bill: bill
      ? { number: text(bill, "nFat"), original: number(bill, "vOrig"), discount: number(bill, "vDesc"), net: number(bill, "vLiq") }
      : undefined,
    installments: all(info, "cobr/dup").map((duplicate) => ({
      number: text(duplicate, "nDup"),
      due: text(duplicate, "dVenc"),
      amount: number(duplicate, "vDup"),
    })),
    totals: {
      icmsBase: number(goods, "vBC"),
      icms: number(goods, "vICMS"),
      icmsStBase: number(goods, "vBCST"),
      icmsSt: number(goods, "vST"),
      products: number(goods, "vProd"),
      freight: number(goods, "vFrete"),
      insurance: number(goods, "vSeg"),
      discount: number(goods, "vDesc"),
      other: number(goods, "vOutro"),
      ipi: number(goods, "vIPI"),
      total: number(goods, "vNF"),
      taxes: number(goods, "vTotTrib"),
    },
    services: services
      ? {
          municipalRegistration: text(emitter, "IM"),
          total: number(services, "vServ"),
          base: number(services, "vBC"),
          iss: number(services, "vISS"),
        }
      : undefined,
    transport: {
      mode: text(transport, "modFrete"),
      carrier: carrier
        ? {
            name: text(carrier, "xNome"),
            taxId: document(carrier),
            stateRegistration: text(carrier, "IE"),
            street: text(carrier, "xEnder"),
            city: text(carrier, "xMun"),
            state: text(carrier, "UF"),
          }
        : undefined,
      vehicle: vehicle ? { plate: text(vehicle, "placa"), state: text(vehicle, "UF"), rntc: text(vehicle, "RNTC") } : undefined,
      volumes: all(transport, "vol").map((volume) => ({
        quantity: number(volume, "qVol"),
        kind: text(volume, "esp"),
        brand: text(volume, "marca"),
        numbering: text(volume, "nVol"),
        gross: number(volume, "pesoB"),
        net: number(volume, "pesoL"),
      })),
    },
    items: danfeItems(info),
    fiscal: text(info, "infAdic/infAdFisco"),
    complement: text(info, "infAdic/infCpl"),
    payments: all(info, "pag/detPag").map((payment) => ({
      means: coded(text(payment, "tPag"), brazilPaymentMeans),
      amount: number(payment, "vPag"),
    })),
    change: number(info, "pag/vTroco"),
    qr: text(supplement, "qrCode"),
    consult: text(supplement, "urlChave"),
  };
}

export function mapBrazil(root: XmlElement): Invoice {
  const info = at(documentOf(root), "infNFe");
  const ide = at(info, "ide");
  const model = text(ide, "mod");
  const purpose = brazilPurposes[text(ide, "finNFe") ?? "1"] ?? { type: "other" };
  const issued = moment(text(ide, "dhEmi"));
  const nature = text(ide, "natOp");
  const { items, icmsRate, ipiRate } = lines(info);
  const { rows, summary } = totals(info, icmsRate, ipiRate);
  const ids = identifiers(root, info, ide);
  return {
    country: "BR",
    type: model === "65" ? "receipt" : purpose.type,
    typeCode: model,
    typeName: model === "65" ? "NFC-e" : purpose.name,
    number: text(ide, "nNF"),
    series: text(ide, "serie"),
    nature: nature ? { name: nature, detail: brazilOperations[text(ide, "tpNF") ?? ""] } : undefined,
    issued: issued.date,
    time: issued.time,
    currency: "BRL",
    seller: party(at(info, "emit"), "enderEmit"),
    buyer: party(at(info, "dest"), "enderDest"),
    lines: items,
    totals: rows,
    summary,
    terms: paymentTerms(info),
    payments: [],
    references: references(ide),
    notes: [text(info, "infAdic/infAdFisco"), text(info, "infAdic/infCpl")].filter((note): note is string => Boolean(note)),
    ids,
    danfe: danfeOf(root, info, ide, ids),
  };
}
