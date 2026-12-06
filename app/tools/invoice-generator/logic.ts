import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";

export type DocumentKind = "quote" | "receipt" | "invoice";
export type CurrencyCode = "PEN" | "MXN" | "COP" | "ARS" | "CLP" | "BRL" | "USD" | "EUR";

export type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
};

export type InvoiceData = {
  kind: DocumentKind;
  number: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  taxRate: number;
  issuerName: string;
  issuerTaxId: string;
  issuerContact: string;
  clientName: string;
  clientTaxId: string;
  clientContact: string;
  notes: string;
  accentColor: string;
  items: InvoiceItem[];
};

export type PdfLabels = {
  kindTitle: string;
  from: string;
  to: string;
  issueDate: string;
  dueDate: string;
  description: string;
  qty: string;
  unitPrice: string;
  amount: string;
  subtotal: string;
  tax: string;
  total: string;
  notes: string;
  locale: string;
};

export const currencies: { code: CurrencyCode; symbol: string; label: string }[] = [
  { code: "PEN", symbol: "S/", label: "PEN (S/)" },
  { code: "MXN", symbol: "$", label: "MXN ($)" },
  { code: "COP", symbol: "$", label: "COP ($)" },
  { code: "ARS", symbol: "$", label: "ARS ($)" },
  { code: "CLP", symbol: "$", label: "CLP ($)" },
  { code: "BRL", symbol: "R$", label: "BRL (R$)" },
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
];

export const documentKinds: DocumentKind[] = ["quote", "receipt", "invoice"];

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function lineTotal(item: Pick<InvoiceItem, "quantity" | "unitPrice">) {
  const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
  return roundMoney(qty * price);
}

export function computeTotals(items: Pick<InvoiceItem, "quantity" | "unitPrice">[], taxRate: number) {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + lineTotal(item), 0));
  const rate = Number.isFinite(taxRate) && taxRate > 0 ? Math.min(100, taxRate) : 0;
  const tax = roundMoney(subtotal * (rate / 100));
  const total = roundMoney(subtotal + tax);
  return { subtotal, tax, total };
}

export function formatMoney(amount: number, currency: CurrencyCode, locale: string) {
  const found = currencies.find((item) => item.code === currency) ?? currencies[0];
  const digits = currency === "CLP" ? 0 : 2;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number.isFinite(amount) ? amount : 0);
  return `${found.symbol} ${formatted}`;
}

function safeText(text: string) {
  return text
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "").trim();
  const value = /^[0-9a-fA-F]{6}$/.test(clean) ? parseInt(clean, 16) : 0x1f2937;
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const paragraphs = safeText(text).split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function buildInvoicePdf(
  data: InvoiceData,
  labels: PdfLabels,
  logo?: { bytes: Uint8Array; mime: string } | null,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const [regular, bold] = await Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)]);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;
  const accent = hexToRgb(data.accentColor);
  const ink = rgb(0.11, 0.12, 0.14);
  const muted = rgb(0.42, 0.45, 0.5);
  const border = rgb(0.86, 0.88, 0.9);
  const subtleBg = rgb(0.965, 0.97, 0.978);

  let page = pdf.addPage([pageWidth, pageHeight]);
  page.drawRectangle({ x: 0, y: pageHeight - 8, width: pageWidth, height: 8, color: accent });

  let y = pageHeight - 46;
  let headerLeftX = margin;

  if (logo) {
    try {
      const embedded = logo.mime === "image/png" ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const maxLogoH = 44;
      const maxLogoW = 110;
      const scale = Math.min(maxLogoW / embedded.width, maxLogoH / embedded.height, 1);
      const w = embedded.width * scale;
      const h = embedded.height * scale;
      page.drawImage(embedded, { x: margin, y: y - h + 10, width: w, height: h });
      headerLeftX = margin + w + 14;
    } catch {
      // Ignore unreadable logos rather than aborting PDF creation.
    }
  }

  const title = safeText(labels.kindTitle.toUpperCase());
  const titleW = bold.widthOfTextAtSize(title, 20);
  page.drawText(title, { x: pageWidth - margin - titleW, y: y - 4, size: 20, font: bold, color: accent });

  if (data.number.trim()) {
    const numText = safeText(data.number.trim());
    const numW = regular.widthOfTextAtSize(numText, 11);
    page.drawText(numText, { x: pageWidth - margin - numW, y: y - 22, size: 11, font: regular, color: muted });
  }

  const issuerHeading = safeText(data.issuerName.trim() || labels.from);
  page.drawText(issuerHeading, { x: headerLeftX, y: y - 4, size: 15, font: bold, color: ink });
  let leftY = y - 20;
  for (const extra of [data.issuerTaxId, data.issuerContact]) {
    if (!extra.trim()) continue;
    for (const line of wrapText(extra, regular, 9.5, 250)) {
      page.drawText(line, { x: headerLeftX, y: leftY, size: 9.5, font: regular, color: muted });
      leftY -= 13;
    }
  }

  y = Math.min(leftY, y - 46) - 14;
  page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.75, color: border });
  y -= 20;

  // Client & Dates row
  page.drawText(safeText(labels.to.toUpperCase()), { x: margin, y, size: 8, font: bold, color: muted });
  let clientY = y - 14;
  page.drawText(safeText(data.clientName.trim() || "-"), { x: margin, y: clientY, size: 11.5, font: bold, color: ink });
  clientY -= 14;
  for (const extra of [data.clientTaxId, data.clientContact]) {
    if (!extra.trim()) continue;
    for (const line of wrapText(extra, regular, 9.5, 280)) {
      page.drawText(line, { x: margin, y: clientY, size: 9.5, font: regular, color: muted });
      clientY -= 13;
    }
  }

  const metaX = pageWidth - margin - 175;
  let metaY = y;
  if (data.issueDate.trim()) {
    page.drawText(safeText(labels.issueDate), { x: metaX, y: metaY, size: 8.5, font: bold, color: muted });
    const val = safeText(data.issueDate.trim());
    page.drawText(val, { x: pageWidth - margin - regular.widthOfTextAtSize(val, 9.5), y: metaY, size: 9.5, font: regular, color: ink });
    metaY -= 16;
  }
  if (data.dueDate.trim()) {
    page.drawText(safeText(labels.dueDate), { x: metaX, y: metaY, size: 8.5, font: bold, color: muted });
    const val = safeText(data.dueDate.trim());
    page.drawText(val, { x: pageWidth - margin - regular.widthOfTextAtSize(val, 9.5), y: metaY, size: 9.5, font: regular, color: ink });
    metaY -= 16;
  }

  y = Math.min(clientY, metaY) - 18;

  // Table header
  const colDesc = margin + 8;
  const colQtyRight = pageWidth - margin - 185;
  const colUnitRight = pageWidth - margin - 95;
  const colTotalRight = pageWidth - margin - 8;

  const drawTableHeader = () => {
    page.drawRectangle({ x: margin, y: y - 22, width: contentWidth, height: 22, color: subtleBg });
    page.drawText(safeText(labels.description), { x: colDesc, y: y - 14.5, size: 8.5, font: bold, color: muted });
    const qtyH = safeText(labels.qty);
    page.drawText(qtyH, { x: colQtyRight - bold.widthOfTextAtSize(qtyH, 8.5), y: y - 14.5, size: 8.5, font: bold, color: muted });
    const unitH = safeText(labels.unitPrice);
    page.drawText(unitH, { x: colUnitRight - bold.widthOfTextAtSize(unitH, 8.5), y: y - 14.5, size: 8.5, font: bold, color: muted });
    const amtH = safeText(labels.amount);
    page.drawText(amtH, { x: colTotalRight - bold.widthOfTextAtSize(amtH, 8.5), y: y - 14.5, size: 8.5, font: bold, color: muted });
    y -= 28;
  };

  drawTableHeader();

  const descMaxWidth = colQtyRight - colDesc - 36;
  for (const item of data.items) {
    const descLines = wrapText(item.description.trim() || "-", regular, 10, descMaxWidth);
    const rowHeight = Math.max(22, descLines.length * 13 + 10);
    if (y - rowHeight < 120) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - 48;
      drawTableHeader();
    }
    let textY = y - 11;
    for (const line of descLines) {
      page.drawText(line, { x: colDesc, y: textY, size: 10, font: regular, color: ink });
      textY -= 13;
    }
    const qtyStr = safeText(String(Number.isFinite(item.quantity) ? item.quantity : 0));
    page.drawText(qtyStr, { x: colQtyRight - regular.widthOfTextAtSize(qtyStr, 10), y: y - 11, size: 10, font: regular, color: ink });

    const unitStr = safeText(formatMoney(item.unitPrice, data.currency, labels.locale));
    page.drawText(unitStr, { x: colUnitRight - regular.widthOfTextAtSize(unitStr, 10), y: y - 11, size: 10, font: regular, color: ink });

    const totalStr = safeText(formatMoney(lineTotal(item), data.currency, labels.locale));
    page.drawText(totalStr, { x: colTotalRight - bold.widthOfTextAtSize(totalStr, 10), y: y - 11, size: 10, font: bold, color: ink });

    y -= rowHeight;
    page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.5, color: border });
    y -= 4;
  }

  // Totals summary
  const totals = computeTotals(data.items, data.taxRate);
  if (y < 140) {
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - 60;
  }
  y -= 14;
  const boxWidth = 215;
  const boxX = pageWidth - margin - boxWidth;

  const drawSummaryRow = (label: string, value: string, strong = false) => {
    const font = strong ? bold : regular;
    const size = strong ? 12 : 10;
    const color = strong ? ink : muted;
    if (strong) {
      page.drawRectangle({ x: boxX - 8, y: y - 7, width: boxWidth + 16, height: 24, color: subtleBg });
    }
    page.drawText(safeText(label), { x: boxX, y, size, font, color });
    const valText = safeText(value);
    page.drawText(valText, { x: colTotalRight - font.widthOfTextAtSize(valText, size), y, size, font, color: strong ? accent : ink });
    y -= strong ? 26 : 18;
  };

  drawSummaryRow(labels.subtotal, formatMoney(totals.subtotal, data.currency, labels.locale));
  if (data.taxRate > 0) {
    drawSummaryRow(`${labels.tax} (${data.taxRate}%)`, formatMoney(totals.tax, data.currency, labels.locale));
  }
  y -= 4;
  drawSummaryRow(labels.total, formatMoney(totals.total, data.currency, labels.locale), true);

  // Notes
  if (data.notes.trim()) {
    y -= 18;
    if (y < 70) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - 54;
    }
    page.drawText(safeText(labels.notes.toUpperCase()), { x: margin, y, size: 8, font: bold, color: muted });
    y -= 14;
    for (const line of wrapText(data.notes.trim(), regular, 9.5, contentWidth)) {
      if (y < 42) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = pageHeight - 48;
      }
      page.drawText(line, { x: margin, y, size: 9.5, font: regular, color: muted });
      y -= 13;
    }
  }

  return pdf.save();
}
