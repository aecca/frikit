import { PDFDocument, type PDFFont, type RGB, rgb, StandardFonts } from "pdf-lib";
import type { Lang } from "~/lib/paths";
import { charsetOf, printableText, wrapText } from "~/lib/pdf-text";
import { recordOf, textOf } from "~/lib/stored";

export const documentKinds = ["quote", "receipt", "invoice"] as const;
export type DocumentKind = (typeof documentKinds)[number];

export const currencyCodes = ["PEN", "MXN", "COP", "ARS", "CLP", "BRL", "USD", "EUR"] as const;
export type CurrencyCode = (typeof currencyCodes)[number];

export const currencyLabels: Record<CurrencyCode, string> = {
  PEN: "PEN (S/)",
  MXN: "MXN ($)",
  COP: "COP ($)",
  ARS: "ARS ($)",
  CLP: "CLP ($)",
  BRL: "BRL (R$)",
  USD: "USD ($)",
  EUR: "EUR (€)",
};

export type Party = { name: string; taxId: string; contact: string };
export type Tax = { name: string; rate: string };
export type Line = { description: string; quantity: number; unitPrice: number };

export type Settings = {
  kind: DocumentKind;
  currency: CurrencyCode | null;
  accent: string;
  issuer: Party;
  taxes: Partial<Record<CurrencyCode, Tax>>;
  notes: Partial<Record<DocumentKind, string>>;
  last: Partial<Record<DocumentKind, string>>;
};

export const blankParty: Party = { name: "", taxId: "", contact: "" };
const defaultAccent = "#1f2937";
export const emptySettings: Settings = {
  kind: "quote",
  currency: null,
  accent: defaultAccent,
  issuer: blankParty,
  taxes: {},
  notes: {},
  last: {},
};

function oneOf<Value extends string>(value: unknown, options: readonly Value[]) {
  return options.find((option) => option === value) ?? null;
}

function partyOf(value: unknown): Party {
  const record = recordOf(value);
  return { name: textOf(record.name, 200), taxId: textOf(record.taxId, 100), contact: textOf(record.contact, 600) };
}

function taxesOf(value: unknown) {
  const record = recordOf(value);
  const taxes: Settings["taxes"] = {};
  for (const code of currencyCodes) {
    const tax = recordOf(record[code]);
    if (typeof tax.name === "string" && typeof tax.rate === "string") taxes[code] = { name: textOf(tax.name, 40), rate: textOf(tax.rate, 12) };
  }
  return taxes;
}

function perKind(value: unknown, longest: number) {
  const record = recordOf(value);
  const texts: Partial<Record<DocumentKind, string>> = {};
  for (const kind of documentKinds) {
    if (typeof record[kind] === "string") texts[kind] = textOf(record[kind], longest);
  }
  return texts;
}

export function readSettings(raw: unknown): Settings {
  const record = recordOf(raw);
  const accent = textOf(record.accent, 7);
  return {
    kind: oneOf(record.kind, documentKinds) ?? "quote",
    currency: oneCurrency(record.currency),
    accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : defaultAccent,
    issuer: partyOf(record.issuer),
    taxes: taxesOf(record.taxes),
    notes: perKind(record.notes, 2000),
    last: perKind(record.last, 60),
  };
}

export function readLogo(raw: unknown) {
  return typeof raw === "string" && raw.startsWith("data:image/png;base64,") && raw.length <= 3_000_000 ? raw : "";
}

export function oneCurrency(value: unknown) {
  return oneOf(value, currencyCodes);
}

type Country = { currency: CurrencyCode; lang: Lang; tax?: Tax };

const countries: Partial<Record<string, Country>> = {
  PE: { currency: "PEN", lang: "es", tax: { name: "IGV", rate: "18" } },
  MX: { currency: "MXN", lang: "es", tax: { name: "IVA", rate: "16" } },
  CO: { currency: "COP", lang: "es", tax: { name: "IVA", rate: "19" } },
  AR: { currency: "ARS", lang: "es", tax: { name: "IVA", rate: "21" } },
  CL: { currency: "CLP", lang: "es", tax: { name: "IVA", rate: "19" } },
  EC: { currency: "USD", lang: "es", tax: { name: "IVA", rate: "15" } },
  SV: { currency: "USD", lang: "es", tax: { name: "IVA", rate: "13" } },
  PA: { currency: "USD", lang: "es", tax: { name: "ITBMS", rate: "7" } },
  ES: { currency: "EUR", lang: "es", tax: { name: "IVA", rate: "21" } },
  PT: { currency: "EUR", lang: "pt", tax: { name: "IVA", rate: "23" } },
  BR: { currency: "BRL", lang: "pt" },
  US: { currency: "USD", lang: "en" },
};

const homes: Partial<Record<CurrencyCode, string>> = { PEN: "PE", MXN: "MX", COP: "CO", ARS: "AR", CLP: "CL", BRL: "BR" };
const languageCurrencies: Record<Lang, CurrencyCode> = { es: "PEN", pt: "BRL", en: "USD" };
const neutralLocales: Record<Lang, string> = { es: "es-419", pt: "pt-BR", en: "en-US" };

function regionOf(locale: string) {
  try {
    return new Intl.Locale(locale).region ?? "";
  } catch {
    return "";
  }
}

function countryOf(currency: CurrencyCode, locale: string) {
  const region = regionOf(locale);
  if (countries[region]?.currency === currency) return region;
  return homes[currency] ?? "";
}

export function startingCurrency(lang: Lang, locale: string): CurrencyCode {
  return countries[regionOf(locale)]?.currency ?? languageCurrencies[lang];
}

export function standardTax(currency: CurrencyCode, locale: string): Tax {
  return countries[countryOf(currency, locale)]?.tax ?? { name: "", rate: "" };
}

export function documentLocale(currency: CurrencyCode, lang: Lang, locale: string) {
  const country = countryOf(currency, locale);
  if (countries[country]?.lang === lang) return `${lang}-${country}`;
  return regionOf(locale) ? locale : neutralLocales[lang];
}

export function nextNumber(last: string | undefined, prefix: string) {
  const match = last ? /^(.*?)(\d+)(\D*)$/.exec(last) : null;
  if (!match) return `${prefix}-0001`;
  const [, head, digits, tail] = match;
  return `${head}${(BigInt(digits) + 1n).toString().padStart(digits.length, "0")}${tail}`;
}

export function localDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function formatDate(iso: string, locale: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "";
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date);
}

function fractionDigits(currency: CurrencyCode) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

function roundTo(value: number, digits: number) {
  const scale = 10 ** digits;
  const scaled = Math.abs(value) * scale;
  return (Math.sign(value) * Math.round(scaled + scaled * Number.EPSILON)) / scale || 0;
}

function isFilled(line: Line) {
  return line.description.trim() !== "" || line.unitPrice !== 0;
}

export function totalsOf(lines: readonly Line[], rate: number, digits: number) {
  const amounts = lines.map((line) => roundTo(line.quantity * line.unitPrice, digits));
  const subtotal = roundTo(amounts.reduce((sum, amount) => sum + amount, 0), digits);
  const tax = roundTo((subtotal * rate) / 100, digits);
  return { amounts, subtotal, tax, total: roundTo(subtotal + tax, digits) };
}

export function validRate(rate: number | null) {
  return rate !== null && Number.isFinite(rate) && rate >= 0 && rate <= 100;
}

export type InvoiceInput = {
  kind: DocumentKind;
  number: string;
  issueDate: string;
  endDate: string;
  currency: CurrencyCode;
  tax: { name: string; rate: number };
  issuer: Party;
  client: Party;
  lines: readonly Line[];
  notes: string;
};

export type ViewLabels = {
  kinds: Record<DocumentKind, string>;
  issueDate: string;
  validUntil: string;
  dueDate: string;
  tax: string;
};

export type InvoiceView = {
  title: string;
  number: string;
  issuer: Party;
  client: Party | null;
  dates: { label: string; value: string }[];
  rows: { description: string; quantity: string; unitPrice: string; amount: string }[];
  subtotal: string;
  tax: { label: string; amount: string } | null;
  total: string;
  notes: string;
};

function trimmed(party: Party): Party {
  return { name: party.name.trim(), taxId: party.taxId.trim(), contact: party.contact.trim() };
}

export function endDateLabel(kind: DocumentKind, labels: Pick<ViewLabels, "validUntil" | "dueDate">) {
  if (kind === "quote") return labels.validUntil;
  if (kind === "invoice") return labels.dueDate;
  return null;
}

export function invoiceView(input: InvoiceInput, labels: ViewLabels, locale: string): InvoiceView {
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: input.currency });
  const count = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 4 });
  const lines = input.lines.filter(isFilled);
  const rate = validRate(input.tax.rate) ? input.tax.rate : 0;
  const totals = totalsOf(lines, rate, fractionDigits(input.currency));
  const client = trimmed(input.client);
  const endLabel = endDateLabel(input.kind, labels);
  const dates = [{ label: labels.issueDate, value: formatDate(input.issueDate, locale) }];
  if (endLabel) dates.push({ label: endLabel, value: formatDate(input.endDate, locale) });

  return {
    title: labels.kinds[input.kind],
    number: input.number.trim(),
    issuer: trimmed(input.issuer),
    client: client.name || client.taxId || client.contact ? client : null,
    dates: dates.filter((date) => date.value),
    rows: lines.map((line, index) => ({
      description: line.description.trim(),
      quantity: count.format(line.quantity),
      unitPrice: money.format(line.unitPrice),
      amount: money.format(totals.amounts[index]),
    })),
    subtotal: money.format(totals.subtotal),
    tax: rate > 0 ? { label: `${input.tax.name.trim() || labels.tax} (${percent.format(rate / 100)})`, amount: money.format(totals.tax) } : null,
    total: money.format(totals.total),
    notes: input.notes.trim(),
  };
}

export function documentText(view: InvoiceView) {
  const parties = [view.issuer, view.client ?? blankParty].flatMap((party) => [party.name, party.taxId, party.contact]);
  return [view.number, ...parties, ...view.rows.map((row) => row.description), view.tax?.label ?? "", view.notes].join("\n");
}

export type PdfLabels = {
  client: string;
  description: string;
  qty: string;
  unitPrice: string;
  amount: string;
  subtotal: string;
  total: string;
  notes: string;
};

export type PdfStyle = { accent: string; logo: string | null; locale: string };

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 44;
const bottom = 52;
const contentWidth = pageWidth - margin * 2;
const ink = rgb(0.11, 0.12, 0.14);
const muted = rgb(0.42, 0.45, 0.5);
const border = rgb(0.86, 0.88, 0.9);
const shade = rgb(0.965, 0.97, 0.978);

function colorOf(hex: string): RGB {
  const value = Number.parseInt((/^#[0-9a-f]{6}$/i.test(hex) ? hex : defaultAccent).slice(1), 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

export async function buildInvoicePdf(view: InvoiceView, labels: PdfLabels, style: PdfStyle): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const charset = charsetOf(regular);
  const print = (text: string) => printableText(text, charset);
  const accent = colorOf(style.accent);
  const title = print(view.title.toLocaleUpperCase(style.locale));
  const number = print(view.number);

  pdf.setTitle([view.title, view.number].filter(Boolean).join(" "));
  pdf.setLanguage(style.locale);
  pdf.setCreator("frikit.app");

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 46;

  const write = (text: string, x: number, at: number, size: number, font: PDFFont, color: RGB) => page.drawText(text, { x, y: at, size, font, color });
  const writeRight = (text: string, x: number, at: number, size: number, font: PDFFont, color: RGB) =>
    write(text, x - font.widthOfTextAtSize(text, size), at, size, font, color);
  const wrap = (text: string, font: PDFFont, size: number, width: number) =>
    print(text)
      .split("\n")
      .flatMap((paragraph) => (paragraph.trim() ? wrapText(paragraph, font, size, width) : [""]));
  const newPage = () => {
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - 48;
  };

  page.drawRectangle({ x: 0, y: pageHeight - 8, width: pageWidth, height: 8, color: accent });

  let left = margin;
  if (style.logo) {
    const image = await pdf.embedPng(style.logo);
    const scale = Math.min(110 / image.width, 44 / image.height, 1);
    page.drawImage(image, { x: margin, y: y - image.height * scale + 10, width: image.width * scale, height: image.height * scale });
    left = margin + image.width * scale + 14;
  }

  writeRight(title, pageWidth - margin, y - 4, 20, bold, accent);
  if (number) writeRight(number, pageWidth - margin, y - 22, 11, regular, muted);

  const headWidth = pageWidth - margin - 24 - Math.max(bold.widthOfTextAtSize(title, 20), regular.widthOfTextAtSize(number, 11)) - left;
  let leftY = y - 4;
  if (view.issuer.name) {
    for (const line of wrap(view.issuer.name, bold, 15, headWidth)) {
      write(line, left, leftY, 15, bold, ink);
      leftY -= 18;
    }
    leftY += 2;
  }
  for (const extra of [view.issuer.taxId, view.issuer.contact]) {
    if (!extra) continue;
    for (const line of wrap(extra, regular, 9.5, headWidth)) {
      write(line, left, leftY, 9.5, regular, muted);
      leftY -= 13;
    }
  }

  y = Math.min(leftY, y - 46) - 14;
  page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.75, color: border });
  y -= 20;

  let clientY = y;
  if (view.client) {
    write(print(labels.client.toLocaleUpperCase(style.locale)), margin, clientY, 8, bold, muted);
    clientY -= 14;
    if (view.client.name) {
      for (const line of wrap(view.client.name, bold, 11.5, 280)) {
        write(line, margin, clientY, 11.5, bold, ink);
        clientY -= 14;
      }
    }
    for (const extra of [view.client.taxId, view.client.contact]) {
      if (!extra) continue;
      for (const line of wrap(extra, regular, 9.5, 280)) {
        write(line, margin, clientY, 9.5, regular, muted);
        clientY -= 13;
      }
    }
  }

  const metaX = pageWidth - margin - 175;
  let metaY = y;
  for (const date of view.dates) {
    write(print(date.label), metaX, metaY, 8.5, bold, muted);
    writeRight(print(date.value), pageWidth - margin, metaY, 9.5, regular, ink);
    metaY -= 16;
  }

  y = Math.min(clientY, metaY) - 18;

  const descX = margin + 8;
  const qtyRight = pageWidth - margin - 185;
  const unitRight = pageWidth - margin - 95;
  const amountRight = pageWidth - margin - 8;
  const descWidth = qtyRight - descX - 36;

  const tableHeader = () => {
    page.drawRectangle({ x: margin, y: y - 22, width: contentWidth, height: 22, color: shade });
    write(print(labels.description), descX, y - 14.5, 8.5, bold, muted);
    writeRight(print(labels.qty), qtyRight, y - 14.5, 8.5, bold, muted);
    writeRight(print(labels.unitPrice), unitRight, y - 14.5, 8.5, bold, muted);
    writeRight(print(labels.amount), amountRight, y - 14.5, 8.5, bold, muted);
    y -= 28;
  };

  tableHeader();
  for (const row of view.rows) {
    const lines = wrap(row.description, regular, 10, descWidth);
    const height = Math.max(22, lines.length * 13 + 10);
    if (y - height < bottom) {
      newPage();
      tableHeader();
    }
    lines.forEach((line, index) => write(line, descX, y - 11 - index * 13, 10, regular, ink));
    writeRight(print(row.quantity), qtyRight, y - 11, 10, regular, ink);
    writeRight(print(row.unitPrice), unitRight, y - 11, 10, regular, ink);
    writeRight(print(row.amount), amountRight, y - 11, 10, bold, ink);
    y -= height;
    page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.5, color: border });
    y -= 4;
  }

  if (y - 110 < bottom) newPage();
  y -= 14;
  const boxWidth = 215;
  const boxX = pageWidth - margin - boxWidth;

  const summaryRow = (label: string, value: string, strong: boolean) => {
    const font = strong ? bold : regular;
    const size = strong ? 12 : 10;
    const amount = print(value);
    const labelLines = wrap(label, font, size, amountRight - boxX - font.widthOfTextAtSize(amount, size) - 12);
    const extra = (labelLines.length - 1) * 14;
    if (strong) page.drawRectangle({ x: boxX - 8, y: y - 7 - extra, width: boxWidth + 16, height: 24 + extra, color: shade });
    labelLines.forEach((line, index) => write(line, boxX, y - index * 14, size, font, strong ? ink : muted));
    writeRight(amount, amountRight, y, size, font, strong ? accent : ink);
    y -= (strong ? 26 : 18) + extra;
  };

  summaryRow(labels.subtotal, view.subtotal, false);
  if (view.tax) summaryRow(view.tax.label, view.tax.amount, false);
  y -= 4;
  summaryRow(labels.total, view.total, true);

  if (view.notes) {
    y -= 18;
    if (y - 30 < bottom) newPage();
    write(print(labels.notes.toLocaleUpperCase(style.locale)), margin, y, 8, bold, muted);
    y -= 14;
    for (const line of wrap(view.notes, regular, 9.5, contentWidth)) {
      if (y < bottom) newPage();
      write(line, margin, y, 9.5, regular, muted);
      y -= 13;
    }
  }

  return pdf.save();
}
