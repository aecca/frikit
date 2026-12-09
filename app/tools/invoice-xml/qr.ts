import QRCode from "qrcode";
import type { SatQuery } from "./model";

type QrLevel = "L" | "M" | "Q" | "H";

export type ModuleGrid = { columns: number; rows: number; dark: (row: number, column: number) => boolean };

export function qrGrid(text: string, level: QrLevel): ModuleGrid {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: level });
  return { columns: modules.size, rows: modules.size, dark: (row, column) => Boolean(modules.get(row, column)) };
}

const satVerifyUrl = "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx";

export function satTotal(text: string | undefined) {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return undefined;
  let whole = BigInt(match[1] || "0");
  const digits = (match[2] ?? "").padEnd(7, "0");
  let fraction = BigInt(digits.slice(0, 6));
  if (Number(digits[6]) >= 5) fraction += 1n;
  if (fraction === 1000000n) {
    fraction = 0n;
    whole += 1n;
  }
  const decimals = fraction.toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole}.${decimals || "0"}`;
}

const rfcFormat = /^[A-Z&Ñ]{3,4}[0-9]{2}(0[1-9]|1[012])(0[1-9]|[12][0-9]|3[01])[A-Z0-9]{2}[0-9A]$/;

const satFormats: Record<keyof SatQuery, RegExp> = {
  uuid: /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/,
  issuer: rfcFormat,
  receiver: rfcFormat,
  total: /^(0|[1-9][0-9]{0,17})\.(0|[0-9]{0,5}[1-9])$/,
  seal: /^[A-Za-z0-9+/]{6}([A-Za-z0-9+/]{2}|[A-Za-z0-9+/]=|==)$/,
};

export function satQuery(fields: Record<keyof SatQuery, string | undefined>): SatQuery | undefined {
  const keys = Object.keys(satFormats) as (keyof SatQuery)[];
  if (!keys.every((key) => satFormats[key].test(fields[key] ?? ""))) return undefined;
  const { uuid = "", issuer = "", receiver = "", total = "", seal = "" } = fields;
  return { uuid, issuer, receiver, total, seal };
}

function xmlRfc(rfc: string) {
  return rfc.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function satQrText(query: SatQuery) {
  return `${satVerifyUrl}?id=${query.uuid}&re=${xmlRfc(query.issuer)}&rr=${xmlRfc(query.receiver)}&tt=${query.total}&fe=${query.seal}`;
}

type SunatQr = {
  ruc?: string;
  type?: string;
  series?: string;
  number?: string;
  igv?: string;
  total?: string;
  issued?: string;
  buyerType?: string;
  buyerId?: string;
  digest?: string;
};

export function sunatQrText(fields: SunatQr) {
  return [
    fields.ruc,
    fields.type,
    fields.series,
    fields.number,
    fields.igv,
    fields.total,
    fields.issued,
    fields.buyerType,
    fields.buyerId,
    fields.digest,
  ]
    .map((value) => value ?? "")
    .join("|");
}

type DianQr = {
  number: string;
  date: string;
  time: string;
  issuer: string;
  buyer: string;
  subtotal: number;
  vat: number;
  otherTaxes: number;
  total: number;
  label: string;
  key: string;
  url: string;
};

export function dianSearchUrl(key: string, testing: boolean) {
  return `https://catalogo-vpfe${testing ? "-hab" : ""}.dian.gov.co/document/searchqr?documentkey=${key}`;
}

function cents(value: number) {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function bare(id: string) {
  return id.replace(/[.\-\s]/g, "");
}

export function dianQrText(fields: DianQr) {
  return [
    `NumFac: ${fields.number}`,
    `FecFac: ${fields.date}`,
    `HorFac: ${fields.time}`,
    `NitFac: ${bare(fields.issuer)}`,
    `DocAdq: ${bare(fields.buyer)}`,
    `ValFac: ${cents(fields.subtotal)}`,
    `ValIva: ${cents(fields.vat)}`,
    `ValOtroIm: ${cents(fields.otherTaxes)}`,
    `ValTolFac: ${cents(fields.total)}`,
    `${fields.label}: ${fields.key}`,
    fields.url,
  ].join("\n");
}
