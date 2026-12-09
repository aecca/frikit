import { type PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import { newPdf, textWidth } from "~/lib/pdf-edit";
import { charsetOf, printableText, wrapText } from "~/lib/pdf-text";
import { code128Bars } from "./code128";
import { drawBars, drawGrid } from "./marks";
import type { Danfe, DanfeItem, Invoice } from "./model";
import { qrGrid } from "./qr";

const cm = 72 / 2.54;
const mm = cm / 10;
const a4 = { width: 595.28, height: 841.89 };
const ink = rgb(0, 0, 0);
const stroke = 0.6;
const pad = 2;
const left = 0.25;
const right = 20.82;
const rowHeight = 0.85;
const titleHeight = 0.42;
const lift = 2.12;
const barModule = 0.72;

type Align = "left" | "right" | "center";
type Box = { left: number; top: number; width: number; height: number };
type Fonts = { regular: PDFFont; bold: PDFFont; charset: ReadonlySet<number> };
type Sizes = [size: number, rows: number][];

const valueSizes: Sizes = [
  [10, 1],
  [9.5, 1],
  [9, 1],
  [8.5, 1],
  [8, 1],
  [7.5, 1],
  [7, 1],
  [6.5, 1],
  [6, 2],
  [5.5, 2],
  [5, 2],
];
const labelSizes: Sizes = [
  [6, 1],
  [5.5, 1],
  [5, 1],
  [5, 2],
];
const cellSizes: Sizes = [
  [7, 1],
  [6.5, 1],
  [6, 1],
  [5.5, 1],
];

const twoDecimals = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantities = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const unitPrices = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 10 });
const rates = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const weights = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const counts = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

const freightModes: Record<string, string> = {
  "0": "0 - REMETENTE",
  "1": "1 - DESTINATÁRIO",
  "2": "2 - TERCEIROS",
  "3": "3 - PRÓPRIO REMETENTE",
  "4": "4 - PRÓPRIO DESTINATÁRIO",
  "9": "9 - SEM FRETE",
};

const consultation = ["Consulta de autenticidade no portal nacional da NF-e", "www.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizadora"];
const noFiscalValue = "EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL";

function shown(format: Intl.NumberFormat, value: number | undefined) {
  return value === undefined ? "" : format.format(value);
}

function day(date: string | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function stamp(moment: { date?: string; time?: string }) {
  return [day(moment.date), moment.time].filter(Boolean).join(" ");
}

function grouped(key: string) {
  return key.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function numbered(value: string | undefined) {
  const digits = (value ?? "").padStart(9, "0");
  return /^\d{9}$/.test(digits) ? digits.replace(/(\d{3})(\d{3})(\d{3})/, "$1.$2.$3") : (value ?? "");
}

function serial(value: string | undefined) {
  return (value ?? "").padStart(3, "0");
}

function fit(font: PDFFont, text: string, width: number, sizes: Sizes) {
  for (const [size, rows] of sizes) {
    const lines = wrapText(text, font, size, width);
    if (lines.length <= rows) return { lines, size };
  }
  const [size, rows] = sizes[sizes.length - 1];
  return { lines: wrapText(text, font, size, width).slice(0, rows), size };
}

class Sheet {
  constructor(
    readonly page: PDFPage,
    readonly fonts: Fonts,
    readonly raise = 0,
  ) {}

  y(top: number) {
    return a4.height - (top - this.raise) * cm;
  }

  clean(text: string) {
    return printableText(text, this.fonts.charset);
  }

  font(bold: boolean) {
    return bold ? this.fonts.bold : this.fonts.regular;
  }

  frame(box: Box) {
    this.page.drawRectangle({
      x: box.left * cm,
      y: this.y(box.top + box.height),
      width: box.width * cm,
      height: box.height * cm,
      borderColor: ink,
      borderWidth: stroke,
    });
  }

  across(top: number, from: number, to: number, dashed = false) {
    this.page.drawLine({
      start: { x: from * cm, y: this.y(top) },
      end: { x: to * cm, y: this.y(top) },
      thickness: dashed ? 0.4 : stroke,
      color: ink,
      dashArray: dashed ? [2, 2] : undefined,
    });
  }

  down(at: number, top: number, bottom: number) {
    this.page.drawLine({ start: { x: at * cm, y: this.y(top) }, end: { x: at * cm, y: this.y(bottom) }, thickness: stroke, color: ink });
  }

  write(text: string, x: number, baseline: number, size: number, bold = false, align: Align = "left", width = 0) {
    const clean = this.clean(text);
    if (!clean) return;
    const font = this.font(bold);
    const room = width - textWidth(font, clean, size);
    const start = align === "right" ? x + room : align === "center" ? x + room / 2 : x;
    this.page.drawText(clean, { x: start, y: baseline, size, font, color: ink });
  }

  fitted(text: string, bold: boolean, width: number, sizes: Sizes) {
    return fit(this.font(bold), this.clean(text), width, sizes);
  }
}

type Cell = { label: string; value?: string; width?: number; bold?: boolean; align?: Align };

function cell(sheet: Sheet, box: Box, { label, value, bold = false, align = "left" }: Cell) {
  sheet.frame(box);
  const x = box.left * cm + pad;
  const width = box.width * cm - pad * 2;
  const top = sheet.y(box.top);
  const caption = sheet.fitted(label, false, width, labelSizes);
  caption.lines.forEach((line, index) => sheet.write(line, x, top - pad - caption.size * 0.8 - index * caption.size, caption.size));
  if (!value) return;
  const content = sheet.fitted(value, bold, width, valueSizes);
  const lead = content.size * 1.1;
  const bottom = sheet.y(box.top + box.height);
  content.lines.forEach((line, index) =>
    sheet.write(line, x, bottom + 3 + (content.lines.length - 1 - index) * lead, content.size, bold, align, width),
  );
}

function row(sheet: Sheet, top: number, cells: Cell[]) {
  let at = left;
  cells.forEach((item, index) => {
    const width = index === cells.length - 1 ? right - at : (item.width ?? 0);
    cell(sheet, { left: at, top, width, height: rowHeight }, item);
    at += width;
  });
}

function heading(sheet: Sheet, text: string, top: number) {
  sheet.write(text, left * cm, sheet.y(top + titleHeight) + 3, 6, true);
}

function centered(sheet: Sheet, lines: { text: string; size: number; bold?: boolean; gap?: number }[], box: Box, top: number) {
  let baseline = sheet.y(box.top) - top;
  for (const line of lines) {
    baseline -= line.size * 0.85 + (line.gap ?? 0);
    sheet.write(line.text, box.left * cm, baseline, line.size, line.bold, "center", box.width * cm);
    baseline -= line.size * 0.25;
  }
}

function stub(sheet: Sheet, invoice: Invoice, danfe: Danfe) {
  const receipt = { left, top: 0.42, width: 16.1, height: rowHeight };
  sheet.frame(receipt);
  const text = `RECEBEMOS DE ${danfe.issuer.name ?? ""} OS PRODUTOS E/OU SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO`;
  const sentence = sheet.fitted(text, false, receipt.width * cm - pad * 2, [
    [7, 2],
    [6.5, 2],
    [6, 2],
    [6, 3],
  ]);
  sentence.lines.forEach((line, index) =>
    sheet.write(line, receipt.left * cm + pad, sheet.y(receipt.top) - pad - sentence.size * 0.85 - index * sentence.size * 1.15, sentence.size),
  );
  cell(sheet, { left, top: 1.27, width: 4.1, height: rowHeight }, { label: "DATA DE RECEBIMENTO" });
  cell(sheet, { left: 4.35, top: 1.27, width: 12, height: rowHeight }, { label: "IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR" });
  const number = { left: 16.35, top: 0.42, width: right - 16.35, height: 1.7 };
  sheet.frame(number);
  centered(
    sheet,
    [
      { text: "NF-e", size: 12, bold: true },
      { text: `Nº ${numbered(invoice.number)}`, size: 10, bold: true, gap: 3 },
      { text: `SÉRIE ${serial(invoice.series)}`, size: 10, bold: true, gap: 2 },
    ],
    number,
    6,
  );
  sheet.across(2.33, left, right, true);
}

function emitter(sheet: Sheet, danfe: Danfe) {
  const box = { left, top: 2.54, width: 10, height: 3.92 };
  sheet.frame(box);
  const width = box.width * cm - pad * 4;
  sheet.write("IDENTIFICAÇÃO DO EMITENTE", box.left * cm + pad, sheet.y(box.top) - pad - 4.8, 6);
  const issuer = danfe.issuer;
  const address = issuer.address;
  const name = sheet.fitted(issuer.name ?? "", true, width, [
    [14, 1],
    [13, 1],
    [12, 1],
    [12, 2],
    [12, 3],
  ]);
  const details = [
    address.street,
    [address.district, address.postalCode ? `CEP ${address.postalCode}` : undefined].filter(Boolean).join(" - "),
    [address.city, address.state].filter(Boolean).join(" - "),
    address.phone ? `Fone: ${address.phone}` : undefined,
  ]
    .filter((line): line is string => Boolean(line))
    .flatMap((line) => wrapText(sheet.clean(line), sheet.fonts.bold, 8, width));
  const height = name.lines.length * name.size * 1.1 + 6 + details.length * 9.6;
  const available = box.height * cm - 12;
  centered(
    sheet,
    [
      ...name.lines.map((text) => ({ text, size: name.size, bold: true })),
      ...details.map((text, index) => ({ text, size: 8, bold: true, gap: index === 0 ? 6 : 1.6 })),
    ],
    box,
    12 + Math.max(0, (available - height) / 2),
  );
}

function identification(sheet: Sheet, invoice: Invoice, danfe: Danfe, folio: number, folios: number) {
  const box = { left: 10.25, top: 2.54, width: 2.54, height: 3.92 };
  sheet.frame(box);
  const width = box.width * cm - pad * 2;
  const words = wrapText("DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA", sheet.fonts.regular, 8, width);
  centered(
    sheet,
    [{ text: "DANFE", size: 14, bold: true }, ...words.map((text, index) => ({ text, size: 8, gap: index === 0 ? 1 : -1.2 }))],
    box,
    3,
  );
  const x = box.left * cm + pad + 2;
  const options = sheet.y(box.top) - 62;
  sheet.write("0 - ENTRADA", x, options, 8);
  sheet.write("1 - SAÍDA", x, options - 9, 8);
  const square = { x: box.left * cm + box.width * cm - pad - 15, y: options - 11, size: 13 };
  sheet.page.drawRectangle({ x: square.x, y: square.y, width: square.size, height: square.size, borderColor: ink, borderWidth: stroke });
  sheet.write(danfe.operation ?? "", square.x, square.y + 3, 10, true, "center", square.size);
  const bottom = options - 9;
  [`Nº ${numbered(invoice.number)}`, `SÉRIE ${serial(invoice.series)}`, `FOLHA ${folio}/${folios}`].forEach((text, index) =>
    sheet.write(text, box.left * cm, bottom - 13 - index * 11.5, 10, true, "center", box.width * cm),
  );
}

function header(sheet: Sheet, invoice: Invoice, danfe: Danfe, folio: number, folios: number) {
  emitter(sheet, danfe);
  identification(sheet, invoice, danfe, folio, folios);
  const barcode = { left: 12.79, top: 2.54, width: right - 12.79, height: 1.48 };
  sheet.frame(barcode);
  const bars = code128Bars(danfe.key);
  const barHeight = 1 * cm;
  drawBars(
    sheet.page,
    bars,
    barcode.left * cm + (barcode.width * cm - bars.modules * barModule) / 2,
    sheet.y(barcode.top) - (barcode.height * cm - barHeight) / 2,
    barModule,
    barHeight,
  );
  cell(sheet, { left: 12.79, top: 4.02, width: barcode.width, height: rowHeight }, { label: "CHAVE DE ACESSO", value: grouped(danfe.key), bold: true, align: "center" });
  const consult = { left: 12.79, top: 4.98, width: barcode.width, height: 1.48 };
  sheet.frame(consult);
  centered(sheet, consultation.map((text, index) => ({ text, size: 8.5, bold: index === 0, gap: index === 0 ? 0 : 2 })), consult, 11);
  cell(sheet, { left, top: 6.46, width: 12.54, height: rowHeight }, { label: "NATUREZA DA OPERAÇÃO", value: invoice.nature?.name });
  cell(
    sheet,
    { left: 12.79, top: 6.46, width: barcode.width, height: rowHeight },
    {
      label: "PROTOCOLO DE AUTORIZAÇÃO DE USO",
      value: danfe.protocol ? `${danfe.protocol.number} - ${stamp(danfe.protocol)}` : undefined,
      align: "center",
    },
  );
  row(sheet, 7.31, [
    { label: "INSCRIÇÃO ESTADUAL", value: danfe.issuer.stateRegistration, width: 6.86 },
    { label: "INSCRIÇÃO ESTADUAL DO SUBST. TRIBUT.", value: danfe.issuer.stStateRegistration, width: 6.86 },
    { label: "CNPJ / CPF", value: danfe.issuer.taxId },
  ]);
}

function recipient(sheet: Sheet, danfe: Danfe) {
  const party = danfe.recipient;
  heading(sheet, "DESTINATÁRIO / REMETENTE", 8.16);
  row(sheet, 8.58, [
    { label: "NOME / RAZÃO SOCIAL", value: party.name, width: 12.32 },
    { label: "CNPJ / CPF", value: party.taxId, bold: true, width: 5.33 },
    { label: "DATA DA EMISSÃO", value: day(danfe.issued.date), align: "center" },
  ]);
  row(sheet, 9.43, [
    { label: "ENDEREÇO", value: party.address.street, width: 10.16 },
    { label: "BAIRRO / DISTRITO", value: party.address.district, width: 4.83 },
    { label: "CEP", value: party.address.postalCode, align: "center", width: 2.67 },
    { label: "DATA DA SAÍDA/ENTRADA", value: day(danfe.moved.date), bold: true, align: "center" },
  ]);
  row(sheet, 10.28, [
    { label: "MUNICÍPIO", value: party.address.city, width: 7.11 },
    { label: "FONE / FAX", value: party.address.phone, width: 4.06 },
    { label: "UF", value: party.address.state, align: "center", width: 1.14 },
    { label: "INSCRIÇÃO ESTADUAL", value: party.stateRegistration, width: 5.33 },
    { label: "HORA DA SAÍDA/ENTRADA", value: danfe.moved.time, bold: true, align: "center" },
  ]);
}

function billLines(sheet: Sheet, danfe: Danfe) {
  const lines: string[][] = [];
  const bill = danfe.bill;
  if (bill) {
    lines.push(
      [
        bill.number ? `NÚMERO: ${bill.number}` : undefined,
        bill.original === undefined ? undefined : `VALOR ORIGINAL: R$ ${twoDecimals.format(bill.original)}`,
        bill.discount === undefined ? undefined : `DESCONTO: R$ ${twoDecimals.format(bill.discount)}`,
        bill.net === undefined ? undefined : `VALOR LÍQUIDO: R$ ${twoDecimals.format(bill.net)}`,
      ].filter((part): part is string => Boolean(part)),
    );
  }
  const duplicates = danfe.installments.map((duplicate) =>
    [
      duplicate.number ? `DUP. ${duplicate.number}` : undefined,
      duplicate.due ? `VENC. ${day(duplicate.due)}` : undefined,
      duplicate.amount === undefined ? undefined : `R$ ${twoDecimals.format(duplicate.amount)}`,
    ]
      .filter(Boolean)
      .join("  "),
  );
  for (let start = 0; start < duplicates.length; start += 4) lines.push(duplicates.slice(start, start + 4));
  return lines.map((parts) => parts.map((part) => sheet.clean(part)));
}

const billLead = 8.5;

function billHeight(lines: string[][]) {
  return Math.max(rowHeight, (lines.length * billLead + pad * 2 + 2) / cm);
}

function billing(sheet: Sheet, lines: string[][], top: number) {
  heading(sheet, "FATURA / DUPLICATAS", top);
  const box = { left, top: top + titleHeight, width: right - left, height: billHeight(lines) };
  sheet.frame(box);
  const column = (box.width * cm - pad * 2) / 4;
  lines.forEach((parts, index) => {
    const baseline = sheet.y(box.top) - pad - 6.5 - index * billLead;
    parts.forEach((part, place) => sheet.write(part, box.left * cm + pad + place * column, baseline, 7, index === 0 && Boolean(lines.length)));
  });
}

function taxes(sheet: Sheet, danfe: Danfe, top: number) {
  const totals = danfe.totals;
  heading(sheet, "CÁLCULO DO IMPOSTO", top);
  const money = (value: number | undefined) => shown(twoDecimals, value);
  row(sheet, top + titleHeight, [
    { label: "BASE DE CÁLCULO DO ICMS", value: money(totals.icmsBase), align: "right", width: 4.06 },
    { label: "VALOR DO ICMS", value: money(totals.icms), align: "right", width: 4.06 },
    { label: "BASE DE CÁLCULO DO ICMS ST", value: money(totals.icmsStBase), align: "right", width: 4.06 },
    { label: "VALOR DO ICMS SUBSTITUIÇÃO", value: money(totals.icmsSt), align: "right", width: 4.06 },
    { label: "VALOR TOTAL DOS PRODUTOS", value: money(totals.products), align: "right" },
  ]);
  row(sheet, top + titleHeight + rowHeight, [
    { label: "VALOR DO FRETE", value: money(totals.freight), align: "right", width: 3.3 },
    { label: "VALOR DO SEGURO", value: money(totals.insurance), align: "right", width: 3.3 },
    { label: "DESCONTO", value: money(totals.discount), align: "right", width: 3.3 },
    { label: "OUTRAS DESPESAS ACESSÓRIAS", value: money(totals.other), align: "right", width: 3.3 },
    { label: "VALOR DO IPI", value: money(totals.ipi), align: "right", width: 3.3 },
    { label: "VALOR TOTAL DA NOTA", value: money(totals.total), align: "right", bold: true },
  ]);
}

function joined(values: (string | undefined)[]) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].join(" / ");
}

function total(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : undefined;
}

function transport(sheet: Sheet, danfe: Danfe, top: number) {
  const { carrier, vehicle, volumes, mode } = danfe.transport;
  heading(sheet, "TRANSPORTADOR / VOLUMES TRANSPORTADOS", top);
  row(sheet, top + titleHeight, [
    { label: "NOME / RAZÃO SOCIAL", value: carrier?.name, width: 9.02 },
    { label: "FRETE POR CONTA", value: mode === undefined ? undefined : (freightModes[mode] ?? mode), width: 2.79 },
    { label: "CÓDIGO ANTT", value: vehicle?.rntc, width: 1.78 },
    { label: "PLACA DO VEÍCULO", value: vehicle?.plate, width: 2.29 },
    { label: "UF", value: vehicle?.state, align: "center", width: 0.76 },
    { label: "CNPJ / CPF", value: carrier?.taxId },
  ]);
  row(sheet, top + titleHeight + rowHeight, [
    { label: "ENDEREÇO", value: carrier?.street, width: 9.02 },
    { label: "MUNICÍPIO", value: carrier?.city, width: 6.86 },
    { label: "UF", value: carrier?.state, align: "center", width: 0.76 },
    { label: "INSCRIÇÃO ESTADUAL", value: carrier?.stateRegistration },
  ]);
  row(sheet, top + titleHeight + rowHeight * 2, [
    { label: "QUANTIDADE", value: shown(counts, total(volumes.map((volume) => volume.quantity))), align: "right", width: 2.92 },
    { label: "ESPÉCIE", value: joined(volumes.map((volume) => volume.kind)), width: 3.05 },
    { label: "MARCA", value: joined(volumes.map((volume) => volume.brand)), width: 3.05 },
    { label: "NUMERAÇÃO", value: joined(volumes.map((volume) => volume.numbering)), width: 4.83 },
    { label: "PESO BRUTO", value: shown(weights, total(volumes.map((volume) => volume.gross))), align: "right", width: 3.43 },
    { label: "PESO LÍQUIDO", value: shown(weights, total(volumes.map((volume) => volume.net))), align: "right" },
  ]);
}

type Column = { label: string; width: number; align: Align; value?: (item: DanfeItem) => string };

function productColumns(items: DanfeItem[]): Column[] {
  const any = (pick: (item: DanfeItem) => number | undefined) => items.some((item) => (pick(item) ?? 0) !== 0);
  const money = (pick: (item: DanfeItem) => number | undefined) => (item: DanfeItem) => shown(twoDecimals, pick(item));
  const simple = items.some((item) => (item.cst?.length ?? 0) > 3);
  const fixed: Column[] = [
    { label: "CÓDIGO PRODUTO", width: 1.55, align: "left", value: (item) => item.code ?? "" },
    { label: "DESCRIÇÃO DO PRODUTO / SERVIÇO", width: 0, align: "left" },
    { label: "NCM/SH", width: 1.3, align: "center", value: (item) => item.ncm ?? "" },
    { label: simple ? "O/CSOSN" : "O/CST", width: 0.8, align: "center", value: (item) => item.cst ?? "" },
    { label: "CFOP", width: 0.75, align: "center", value: (item) => item.cfop ?? "" },
    { label: "UN", width: 0.75, align: "center", value: (item) => item.unit ?? "" },
    { label: "QUANT.", width: 1.2, align: "right", value: (item) => shown(quantities, item.quantity) },
    { label: "VALOR UNIT.", width: 1.4, align: "right", value: (item) => shown(unitPrices, item.unitPrice) },
    ...(any((item) => item.discount) ? [{ label: "VALOR DESC.", width: 1.1, align: "right" as const, value: money((item) => item.discount) }] : []),
    { label: "VALOR TOTAL", width: 1.4, align: "right", value: money((item) => item.total) },
    { label: "B.CÁLC. ICMS", width: 1.3, align: "right", value: money((item) => item.icmsBase) },
    ...(any((item) => item.icmsStBase)
      ? [{ label: "B.CÁLC. ICMS ST", width: 1.2, align: "right" as const, value: money((item) => item.icmsStBase) }]
      : []),
    { label: "VALOR ICMS", width: 1.2, align: "right", value: money((item) => item.icms) },
    ...(any((item) => item.icmsSt) ? [{ label: "VALOR ICMS ST", width: 1.15, align: "right" as const, value: money((item) => item.icmsSt) }] : []),
    { label: "VALOR IPI", width: 1.1, align: "right", value: money((item) => item.ipi) },
    { label: "ALÍQ. ICMS", width: 0.8, align: "right", value: (item) => shown(rates, item.icmsRate) },
    { label: "ALÍQ. IPI", width: 0.8, align: "right", value: (item) => shown(rates, item.ipiRate) },
  ];
  const used = fixed.reduce((sum, column) => sum + column.width, 0);
  return fixed.map((column) => (column.value ? column : { ...column, width: right - left - used }));
}

const itemSize = 7;
const itemLead = 7.8;
const extraSize = 6;
const extraLead = 6.8;
const headerLead = 6.2;

type ItemRow = { item: DanfeItem; description: string[]; extra: string[]; height: number };

function itemRows(sheet: Sheet, items: DanfeItem[], width: number): ItemRow[] {
  return items.map((item) => {
    const description = wrapText(sheet.clean(item.description), sheet.fonts.regular, itemSize, width);
    const extra = item.extra ? wrapText(sheet.clean(item.extra), sheet.fonts.regular, extraSize, width) : [];
    const height = Math.max(1, description.length) * itemLead + extra.length * extraLead + 4;
    return { item, description, extra, height };
  });
}

function columnHeads(sheet: Sheet, columns: Column[]) {
  return columns.map((column) => wrapText(column.label, sheet.fonts.bold, 5.5, column.width * cm - pad * 2).slice(0, 3));
}

function headHeight(heads: string[][]) {
  return Math.max(...heads.map((lines) => lines.length)) * headerLead + pad * 2;
}

function products(sheet: Sheet, columns: Column[], heads: string[][], rows: ItemRow[], top: number, height: number) {
  heading(sheet, "DADOS DOS PRODUTOS / SERVIÇOS", top - titleHeight);
  const box = { left, top, width: right - left, height };
  sheet.frame(box);
  const starts: number[] = [];
  columns.reduce((at, column) => {
    starts.push(at);
    return at + column.width;
  }, left);
  const head = headHeight(heads);
  starts.slice(1).forEach((at) => sheet.down(at, top, top + height));
  sheet.across(top + head / cm, left, right);
  heads.forEach((lines, index) =>
    lines.forEach((line, place) =>
      sheet.write(line, starts[index] * cm, sheet.y(top) - pad - 4.6 - place * headerLead, 5.5, true, "center", columns[index].width * cm),
    ),
  );
  let y = sheet.y(top) - head;
  rows.forEach((entry, index) => {
    const baseline = y - 2 - itemSize * 0.8;
    columns.forEach((column, place) => {
      const x = starts[place] * cm + pad;
      const width = column.width * cm - pad * 2;
      if (!column.value) {
        entry.description.forEach((line, offset) => sheet.write(line, x, baseline - offset * itemLead, itemSize));
        const below = baseline - Math.max(1, entry.description.length) * itemLead + itemLead - extraLead;
        entry.extra.forEach((line, offset) => sheet.write(line, x, below - offset * extraLead, extraSize));
        return;
      }
      const value = sheet.fitted(column.value(entry.item), false, width, cellSizes);
      sheet.write(value.lines[0] ?? "", x, baseline, value.size, false, column.align, width);
    });
    y -= entry.height;
    if (index < rows.length - 1) {
      sheet.page.drawLine({ start: { x: left * cm, y }, end: { x: right * cm, y }, thickness: 0.3, color: ink, dashArray: [1.5, 1.5] });
    }
  });
}

function services(sheet: Sheet, danfe: Danfe, top: number) {
  const service = danfe.services;
  if (!service) return;
  const money = (value: number | undefined) => shown(twoDecimals, value);
  heading(sheet, "CÁLCULO DO ISSQN", top);
  row(sheet, top + titleHeight, [
    { label: "INSCRIÇÃO MUNICIPAL", value: service.municipalRegistration, width: 5.08 },
    { label: "VALOR TOTAL DOS SERVIÇOS", value: money(service.total), align: "right", width: 5.08 },
    { label: "BASE DE CÁLCULO DO ISSQN", value: money(service.base), align: "right", width: 5.08 },
    { label: "VALOR DO ISSQN", value: money(service.iss), align: "right" },
  ]);
}

const noteSize = 7;
const noteLead = 7.9;
const notesWidth = 12.95;

function noteLines(sheet: Sheet, invoice: Invoice, danfe: Danfe) {
  const paragraphs = [invoice.ids.testing ? noFiscalValue : undefined, danfe.fiscal, danfe.complement].filter(
    (paragraph): paragraph is string => Boolean(paragraph),
  );
  return paragraphs.flatMap((paragraph) =>
    sheet
      .clean(paragraph)
      .split("\n")
      .flatMap((line) => wrapText(line, sheet.fonts.regular, noteSize, notesWidth * cm - pad * 2)),
  );
}

function notesBox(sheet: Sheet, label: string, lines: string[], box: Box) {
  sheet.frame(box);
  sheet.write(label, box.left * cm + pad, sheet.y(box.top) - pad - 4.8, 6);
  lines.forEach((line, index) => sheet.write(line, box.left * cm + pad, sheet.y(box.top) - 14 - index * noteLead, noteSize));
}

function noteCapacity(height: number) {
  return Math.max(0, Math.floor((height * cm - 14 - pad) / noteLead) + 1);
}

type Folio = { rows: ItemRow[]; notes: string[] };

function portrait(document: PDFDocument, fonts: Fonts, invoice: Invoice, danfe: Danfe) {
  const first = document.addPage([a4.width, a4.height]);
  const sheet = new Sheet(first, fonts);
  const columns = productColumns(danfe.items);
  const heads = columnHeads(sheet, columns);
  const head = headHeight(heads) / cm;
  const description = columns.find((column) => !column.value)?.width ?? 1;
  const rows = itemRows(sheet, danfe.items, description * cm - pad * 2);
  const bill = billLines(sheet, danfe);
  const billed = bill.length > 0;
  const shift = billed ? billHeight(bill) - rowHeight : -(titleHeight + rowHeight);
  const productsTop = 17.87 + shift;
  const productsBottom = danfe.services ? 24.64 : 25.91;
  const notes = noteLines(sheet, invoice, danfe);
  const notesHeight = 29.4 - 26.33;
  const firstNotes = noteCapacity(notesHeight);
  const laterTop = 8.16 + titleHeight;
  const laterBottom = 29.4 + lift;

  const folios: Folio[] = [{ rows: [], notes: notes.slice(0, firstNotes) }];
  let room = (productsBottom - productsTop - head) * cm;
  for (const entry of rows) {
    if (entry.height > room && folios.at(-1)?.rows.length) {
      folios.push({ rows: [], notes: [] });
      room = (laterBottom - laterTop - head) * cm;
    }
    folios.at(-1)?.rows.push(entry);
    room -= entry.height;
  }
  let rest = notes.slice(firstNotes);
  while (rest.length > 0) {
    const last = folios.at(-1);
    const shared = folios.length > 1 && last && last.notes.length === 0;
    const space = shared ? room - (titleHeight + 0.3) * cm : 0;
    const fits = shared ? noteCapacity(space / cm) : 0;
    if (shared && last && fits > 0 && space > 20) {
      last.notes = rest.slice(0, fits);
      rest = rest.slice(fits);
      continue;
    }
    const capacity = noteCapacity(laterBottom - laterTop);
    folios.push({ rows: [], notes: rest.slice(0, capacity) });
    rest = rest.slice(capacity);
    room = 0;
  }

  folios.forEach((folio, index) => {
    const current = index === 0 ? sheet : new Sheet(document.addPage([a4.width, a4.height]), fonts, lift);
    header(current, invoice, danfe, index + 1, folios.length);
    if (index === 0) {
      stub(current, invoice, danfe);
      recipient(current, danfe);
      if (billed) billing(current, bill, 11.09);
      taxes(current, danfe, 12.36 + shift);
      transport(current, danfe, 14.48 + shift);
      products(current, columns, heads, folio.rows, productsTop, productsBottom - productsTop);
      services(current, danfe, 24.64);
      heading(current, "DADOS ADICIONAIS", 25.91);
      notesBox(current, "INFORMAÇÕES COMPLEMENTARES", folio.notes, { left, top: 26.33, width: notesWidth, height: notesHeight });
      cell(current, { left: left + notesWidth, top: 26.33, width: right - left - notesWidth, height: notesHeight }, { label: "RESERVADO AO FISCO" });
      return;
    }
    let top = laterTop;
    if (folio.rows.length > 0) {
      const height = head + folio.rows.reduce((sum, entry) => sum + entry.height, 0) / cm + 0.1;
      products(current, columns, heads, folio.rows, top, height);
      top += height + 0.3;
    }
    if (folio.notes.length > 0) {
      heading(current, "DADOS ADICIONAIS", top);
      const height = (folio.notes.length - 1) * (noteLead / cm) + (14 + pad * 2) / cm;
      notesBox(current, "INFORMAÇÕES COMPLEMENTARES (CONTINUAÇÃO)", folio.notes, { left, top: top + titleHeight, width: right - left, height });
    }
  });
}

const tapeWidth = 80 * mm;
const tapeMargin = 4 * mm;
const tapeContent = tapeWidth - tapeMargin * 2;
const tapeLimit = 14000;

type Mark = { height: number; draw: (page: PDFPage, top: number) => void };

class Tape {
  readonly marks: Mark[] = [];

  constructor(readonly fonts: Fonts) {}

  clean(text: string) {
    return printableText(text, this.fonts.charset);
  }

  font(bold: boolean) {
    return bold ? this.fonts.bold : this.fonts.regular;
  }

  gap(height: number) {
    this.marks.push({ height, draw: () => undefined });
  }

  text(text: string | undefined, size: number, bold = false, align: Align = "left") {
    if (!text) return;
    const font = this.font(bold);
    for (const paragraph of this.clean(text).split("\n")) {
      for (const line of wrapText(paragraph, font, size, tapeContent)) {
        this.marks.push({
          height: size * 1.3,
          draw: (page, top) => {
            const room = tapeContent - textWidth(font, line, size);
            const x = tapeMargin + (align === "center" ? room / 2 : align === "right" ? room : 0);
            page.drawText(line, { x, y: top - size, size, font, color: ink });
          },
        });
      }
    }
  }

  pair(label: string, value: string, size: number, bold = false) {
    const font = this.font(bold);
    const right = this.clean(value);
    const valueWidth = textWidth(font, right, size);
    const lines = wrapText(this.clean(label), font, size, Math.max(20, tapeContent - valueWidth - 6));
    lines.forEach((line, index) =>
      this.marks.push({
        height: size * 1.3,
        draw: (page, top) => {
          page.drawText(line, { x: tapeMargin, y: top - size, size, font, color: ink });
          if (index === 0) page.drawText(right, { x: tapeMargin + tapeContent - valueWidth, y: top - size, size, font, color: ink });
        },
      }),
    );
  }

  rule() {
    this.marks.push({
      height: 6,
      draw: (page, top) =>
        page.drawLine({
          start: { x: tapeMargin, y: top - 3 },
          end: { x: tapeMargin + tapeContent, y: top - 3 },
          thickness: 0.4,
          color: ink,
          dashArray: [2, 2],
        }),
    });
  }

  code(text: string, side: number) {
    const grid = qrGrid(text, "M");
    this.marks.push({ height: side, draw: (page, top) => drawGrid(page, grid, tapeMargin + (tapeContent - side) / 2, top, side / grid.columns) });
  }

  print(document: PDFDocument) {
    let start = 0;
    while (start < this.marks.length) {
      let height = 0;
      let end = start;
      while (end < this.marks.length && (end === start || height + this.marks[end].height <= tapeLimit)) {
        height += this.marks[end].height;
        end += 1;
      }
      const page = document.addPage([tapeWidth, height + tapeMargin * 2]);
      let top = height + tapeMargin;
      for (const mark of this.marks.slice(start, end)) {
        mark.draw(page, top);
        top -= mark.height;
      }
      start = end;
    }
  }
}

function consumer(danfe: Danfe) {
  const party = danfe.recipient;
  if (!party.taxId) return "CONSUMIDOR NÃO IDENTIFICADO";
  const kind = party.foreign ? "Id. Estrangeiro" : party.taxId.includes("/") ? "CNPJ" : "CPF";
  return `CONSUMIDOR ${kind}: ${party.taxId}`;
}

function receipt(document: PDFDocument, fonts: Fonts, invoice: Invoice, danfe: Danfe) {
  const tape = new Tape(fonts);
  const issuer = danfe.issuer;
  const address = issuer.address;
  const money = (value: number | undefined) => shown(twoDecimals, value);
  const pending = danfe.emission === "9" && !danfe.protocol;
  tape.text(issuer.name, 8, true, "center");
  tape.text(issuer.taxId ? `CNPJ: ${issuer.taxId}` : undefined, 7, false, "center");
  tape.text(
    [address.street, address.district, [address.city, address.state].filter(Boolean).join(" - "), address.postalCode]
      .filter(Boolean)
      .join(", "),
    7,
    false,
    "center",
  );
  tape.text("Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica", 7, true, "center");
  if (pending) {
    tape.gap(3);
    tape.text("EMITIDA EM CONTINGÊNCIA", 8, true, "center");
    tape.text("Pendente de autorização", 8, true, "center");
  }
  tape.rule();
  tape.pair("Código Descrição", "", 6.5, true);
  tape.pair("Qtde UN x Vl Unit", "Vl Total", 6.5, true);
  for (const item of danfe.items) {
    tape.text([item.code, item.description].filter(Boolean).join(" "), 7);
    tape.pair(`${shown(quantities, item.quantity)} ${item.unit ?? ""} x ${shown(unitPrices, item.unitPrice)}`, money(item.total), 7);
  }
  tape.rule();
  const totals = danfe.totals;
  const additions = (totals.freight ?? 0) + (totals.insurance ?? 0) + (totals.other ?? 0);
  const discount = totals.discount ?? 0;
  tape.pair("Qtde. total de itens", counts.format(danfe.items.length), 7);
  tape.pair("Valor total R$", money(totals.products), 7);
  if (discount > 0) tape.pair("Desconto R$", money(discount), 7);
  if (additions > 0) tape.pair("Acréscimos R$", money(additions), 7);
  if (discount > 0 || additions > 0) tape.pair("Valor a Pagar R$", money(totals.total), 7.5, true);
  tape.pair("FORMA PAGAMENTO", "VALOR PAGO R$", 6.5, true);
  for (const payment of danfe.payments) tape.pair(payment.means?.name ?? payment.means?.code ?? "", money(payment.amount), 7);
  if (danfe.change !== undefined) tape.pair("Troco R$", money(danfe.change), 7);
  tape.rule();
  tape.text("Consulte pela Chave de Acesso em", 7, true, "center");
  tape.text(danfe.consult, 7, false, "center");
  tape.text(grouped(danfe.key), 7, false, "center");
  tape.rule();
  tape.text(consumer(danfe), 7, true, "center");
  if (danfe.recipient.taxId) tape.text(danfe.recipient.name, 7, false, "center");
  tape.text(`NFC-e nº ${invoice.number ?? ""} Série ${invoice.series ?? ""} ${stamp(danfe.issued)}`, 7, true, "center");
  if (danfe.protocol) {
    tape.text(`Protocolo de autorização: ${danfe.protocol.number}`, 7, false, "center");
    tape.text(`Data de autorização: ${stamp(danfe.protocol)}`, 7, false, "center");
  } else if (pending) {
    tape.text("EMITIDA EM CONTINGÊNCIA", 8, true, "center");
    tape.text("Pendente de autorização", 8, true, "center");
  }
  if (danfe.qr) {
    tape.gap(3 * mm);
    tape.code(danfe.qr, 24 * mm);
    tape.gap(3 * mm);
  }
  if (invoice.ids.testing) tape.text("EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO – SEM VALOR FISCAL", 7, true, "center");
  tape.text(danfe.fiscal, 7, false, "center");
  const taxes = danfe.totals.taxes && !/12\.741/.test(danfe.complement ?? "") ? danfe.totals.taxes : undefined;
  if (danfe.complement || taxes) tape.rule();
  tape.text(danfe.complement, 6.5);
  if (taxes) tape.text(`Tributos Totais Incidentes (Lei Federal 12.741/2012): R$ ${money(taxes)}`, 6.5);
  tape.print(document);
}

export async function danfePdf(invoice: Invoice, danfe: Danfe) {
  const document = await newPdf();
  const consumerReceipt = danfe.model === "65";
  const [regular, bold] = await Promise.all(
    consumerReceipt
      ? [document.embedFont(StandardFonts.Helvetica), document.embedFont(StandardFonts.HelveticaBold)]
      : [document.embedFont(StandardFonts.TimesRoman), document.embedFont(StandardFonts.TimesRomanBold)],
  );
  const fonts = { regular, bold, charset: charsetOf(regular) };
  document.setTitle(printableText(`DANFE ${consumerReceipt ? "NFC-e" : "NF-e"} ${invoice.number ?? danfe.key}`, fonts.charset));
  document.setLanguage("pt-BR");
  if (consumerReceipt) receipt(document, fonts, invoice, danfe);
  else portrait(document, fonts, invoice, danfe);
  return document.save();
}
