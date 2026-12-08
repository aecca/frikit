import { type PDFDocument, type PDFFont, type PDFPage, type RGB, rgb, StandardFonts } from "pdf-lib";
import { newPdf } from "~/lib/pdf-edit";
import { canPrint, charsetOf, printableText } from "~/lib/pdf-text";
import type { Lang } from "~/lib/paths";
import { batchSummary, groupKey, otherParty } from "./batch";
import { formatDate, money, vocabulary } from "./labels";
import type { Invoice, Receipt } from "./model";
import { documentName, documentTotal, type Field, invoiceView, type InvoiceView, type LineView } from "./view";

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 48;
const bottom = margin + 26;
const contentWidth = pageWidth - margin * 2;
const ink = rgb(0.12, 0.12, 0.12);
const muted = rgb(0.4, 0.4, 0.4);
const rule = rgb(0.84, 0.84, 0.84);
const good = rgb(0.09, 0.45, 0.26);
const bad = rgb(0.72, 0.13, 0.09);

type Style = { font: PDFFont; size: number; color: RGB; lead: number };

class Layout {
  readonly pages: PDFPage[] = [];
  readonly body: Style;
  readonly strong: Style;
  readonly small: Style;
  readonly label: Style;
  readonly heading: Style;
  private page: PDFPage | undefined;
  private readonly advances = new Map<PDFFont, Map<string, number>>();
  y = 0;

  constructor(
    private readonly document: PDFDocument,
    private readonly regular: PDFFont,
    bold: PDFFont,
    private readonly charset: ReadonlySet<number>,
  ) {
    this.body = { font: regular, size: 9.5, color: ink, lead: 13 };
    this.strong = { font: bold, size: 9.5, color: ink, lead: 13 };
    this.small = { font: regular, size: 8, color: muted, lead: 11 };
    this.label = { font: bold, size: 8, color: muted, lead: 11 };
    this.heading = { font: bold, size: 11, color: ink, lead: 16 };
  }

  style(base: Style, changes: Partial<Style>): Style {
    return { ...base, ...changes };
  }

  addPage() {
    this.page = this.document.addPage([pageWidth, pageHeight]);
    this.pages.push(this.page);
    this.y = pageHeight - margin;
  }

  room(height: number) {
    if (!this.page || this.y - height < bottom) {
      this.addPage();
      return true;
    }
    return false;
  }

  clean(text: string) {
    return printableText(text, this.charset);
  }

  measure(text: string, font: PDFFont, size: number) {
    let known = this.advances.get(font);
    if (!known) {
      known = new Map();
      this.advances.set(font, known);
    }
    let total = 0;
    for (const character of text) {
      let advance = known.get(character);
      if (advance === undefined) {
        advance = font.widthOfTextAtSize(character, 1000);
        known.set(character, advance);
      }
      total += advance;
    }
    return (total * size) / 1000;
  }

  width(text: string, style: Style) {
    return this.measure(text, style.font, style.size);
  }

  wrap(text: string, style: Style, width: number) {
    const lines: string[] = [];
    for (const paragraph of this.clean(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(" ").filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (this.width(candidate, style) <= width) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        if (this.width(word, style) <= width) {
          line = word;
          continue;
        }
        for (const character of word) {
          if (line && this.width(line + character, style) > width) {
            lines.push(line);
            line = character;
          } else {
            line += character;
          }
        }
      }
      lines.push(line);
    }
    return lines;
  }

  fit(text: string, style: Style, width: number) {
    const clean = this.clean(text);
    let size = style.size;
    while (size > 6 && this.measure(clean, style.font, size) > width) size -= 0.5;
    return { text: clean, style: this.style(style, { size }) };
  }

  draw(text: string, x: number, top: number, style: Style, align: "left" | "right" = "left", boxWidth = 0) {
    if (!this.page || !text) return;
    const left = align === "right" ? x + boxWidth - this.width(text, style) : x;
    this.page.drawText(text, { x: left, y: top - style.size, size: style.size, font: style.font, color: style.color });
  }

  lines(lines: string[], x: number, top: number, style: Style, align: "left" | "right" = "left", boxWidth = 0) {
    lines.forEach((line, index) => this.draw(line, x, top - index * style.lead, style, align, boxWidth));
    return lines.length * style.lead;
  }

  ruleAt(top: number, x = margin, width = contentWidth) {
    this.page?.drawLine({ start: { x, y: top }, end: { x: x + width, y: top }, thickness: 0.5, color: rule });
  }

  footer(text: string, pageLabel: (number: number, total: number) => string) {
    const footerText = this.clean(text);
    this.pages.forEach((page, index) => {
      const label = this.clean(pageLabel(index + 1, this.pages.length));
      const y = margin - 18;
      page.drawText(footerText, { x: margin, y, size: this.small.size, font: this.regular, color: muted });
      const width = this.measure(label, this.regular, this.small.size);
      page.drawText(label, { x: pageWidth - margin - width, y, size: this.small.size, font: this.regular, color: muted });
    });
  }
}

function section(layout: Layout, title: string, firstBlock: number) {
  layout.y -= 14;
  layout.room(layout.heading.lead + firstBlock);
  layout.draw(layout.clean(title), margin, layout.y, layout.heading);
  layout.y -= layout.heading.lead + 2;
}

function fieldHeight(layout: Layout, field: Field, labelWidth: number, valueWidth: number) {
  const label = layout.wrap(field.label, layout.small, labelWidth);
  const value = layout.wrap(field.value, layout.body, valueWidth);
  const detail = field.detail ? layout.wrap(field.detail, layout.small, valueWidth) : [];
  return {
    label,
    value,
    detail,
    height: Math.max(label.length * layout.small.lead, value.length * layout.body.lead + detail.length * layout.small.lead) + 4,
  };
}

function fieldList(layout: Layout, fields: Field[], indent = 0) {
  const labelWidth = 150 - indent;
  const valueWidth = contentWidth - 150 - 8;
  for (const field of fields) {
    const measured = fieldHeight(layout, field, labelWidth - 8, valueWidth);
    layout.room(measured.height);
    const top = layout.y;
    layout.lines(measured.label, margin + indent, top - 1, layout.small);
    const used = layout.lines(measured.value, margin + 150 + 8, top, layout.body);
    layout.lines(measured.detail, margin + 150 + 8, top - used, layout.small);
    layout.y -= measured.height;
  }
}

function fieldsSection(layout: Layout, title: string, fields: Field[]) {
  if (fields.length === 0) return;
  const first = fieldHeight(layout, fields[0], 142, contentWidth - 158).height;
  section(layout, title, first);
  fieldList(layout, fields);
}

function stackedHeight(layout: Layout, fields: Field[], width: number) {
  return fields.reduce(
    (sum, field) =>
      sum +
      layout.wrap(field.label, layout.small, width).length * layout.small.lead +
      layout.wrap(field.value, layout.body, width).length * layout.body.lead +
      (field.detail ? layout.wrap(field.detail, layout.small, width).length * layout.small.lead : 0) +
      5,
    0,
  );
}

function stacked(layout: Layout, fields: Field[], x: number, top: number, width: number) {
  let y = top;
  for (const field of fields) {
    y -= layout.lines(layout.wrap(field.label, layout.small, width), x, y, layout.small);
    y -= layout.lines(layout.wrap(field.value, layout.body, width), x, y, layout.body);
    if (field.detail) y -= layout.lines(layout.wrap(field.detail, layout.small, width), x, y, layout.small);
    y -= 5;
  }
  return top - y;
}

function facts(layout: Layout, fields: Field[]) {
  const gap = 16;
  const width = (contentWidth - gap * 2) / 3;
  for (let start = 0; start < fields.length; start += 3) {
    const row = fields.slice(start, start + 3);
    const height = Math.max(...row.map((field) => stackedHeight(layout, [field], width)));
    layout.room(height);
    row.forEach((field, index) => stacked(layout, [field], margin + index * (width + gap), layout.y, width));
    layout.y -= height;
  }
}

function parties(layout: Layout, view: InvoiceView) {
  const gap = 24;
  const width = (contentWidth - gap) / 2;
  const blocks = [view.seller, view.buyer].map((party) => {
    const name = party.name ? layout.wrap(party.name, layout.strong, width) : [];
    return {
      party,
      name,
      height:
        layout.heading.lead + name.length * layout.strong.lead + 4 + stackedHeight(layout, party.fields, width),
    };
  });
  const height = Math.max(...blocks.map((block) => block.height));
  layout.y -= 14;
  layout.room(height);
  blocks.forEach((block, index) => {
    const x = margin + index * (width + gap);
    let y = layout.y;
    layout.draw(layout.clean(block.party.title), x, y, layout.heading);
    y -= layout.heading.lead;
    y -= layout.lines(block.name, x, y, layout.strong) + 4;
    stacked(layout, block.party.fields, x, y, width);
  });
  layout.y -= height;
}

type Column = { key: "description" | "quantity" | "unit" | "unitPrice" | "discount" | "amount"; label: string; width: number; align: "left" | "right" };

function items(layout: Layout, view: InvoiceView, lang: Lang) {
  if (view.lines.length === 0) return;
  const vocab = vocabulary[lang];
  const fixed: Column[] = [
    { key: "quantity", label: vocab.quantity, width: 54, align: "right" },
    ...(view.columns.unit ? [{ key: "unit", label: vocab.unit, width: 66, align: "left" } as Column] : []),
    { key: "unitPrice", label: vocab.unitPrice, width: 82, align: "right" },
    ...(view.columns.discount ? [{ key: "discount", label: vocab.discount, width: 70, align: "right" } as Column] : []),
    { key: "amount", label: vocab.amount, width: 86, align: "right" },
  ];
  const descriptionWidth = contentWidth - fixed.reduce((sum, column) => sum + column.width, 0);
  const columns: Column[] = [{ key: "description", label: vocab.description, width: descriptionWidth, align: "left" }, ...fixed];
  const padding = 8;
  let left = margin;
  const positions = columns.map((column) => {
    const position = left;
    left += column.width;
    return position;
  });

  const labels = columns.map((column) => layout.wrap(column.label, layout.label, column.width - padding));
  const headerHeight = Math.max(...labels.map((lines) => lines.length)) * layout.label.lead + 6;
  const freshRoom = pageHeight - margin - headerHeight - bottom - 8;
  let rowsOnPage = 0;
  const header = () => {
    rowsOnPage = 0;
    columns.forEach((column, index) =>
      layout.lines(
        labels[index],
        positions[index] + (column.align === "left" && index > 0 ? padding : 0),
        layout.y,
        layout.label,
        column.align,
        column.width - (column.align === "right" ? 0 : padding),
      ),
    );
    layout.y -= headerHeight;
    layout.ruleAt(layout.y + 3);
  };

  section(layout, vocab.sections.items, 60);
  header();

  view.lines.forEach((line: LineView) => {
    const text = [...(line.code ? [{ text: line.code, style: layout.small }] : []), { text: line.description, style: layout.body }];
    const description = text.flatMap((part) =>
      layout.wrap(part.text, part.style, descriptionWidth - padding).map((value) => ({ value, style: part.style })),
    );
    const cells = columns.slice(1).map((column) => {
      const value = column.key === "description" ? undefined : line[column.key];
      return value ? layout.fit(value, layout.body, column.width - padding) : undefined;
    });
    const freeHeight = line.free ? layout.small.lead : 0;
    const rowHeight = Math.max(
      description.reduce((sum, part) => sum + part.style.lead, 0),
      layout.body.lead + freeHeight,
    );
    let index = 0;
    let first = true;
    let moved = false;
    while (index < description.length || first) {
      const available = layout.y - bottom - 8;
      if (first && !moved && rowsOnPage > 0 && rowHeight > available && rowHeight <= freshRoom) {
        moved = true;
        layout.addPage();
        header();
        continue;
      }
      let fits = 0;
      let used = 0;
      while (index + fits < description.length && used + description[index + fits].style.lead <= available) {
        used += description[index + fits].style.lead;
        fits += 1;
      }
      const needed = first ? Math.max(used, layout.body.lead + freeHeight) : used;
      if ((fits === 0 && index < description.length) || needed > available) {
        layout.addPage();
        header();
        continue;
      }
      const top = layout.y - 4;
      let y = top;
      for (const part of description.slice(index, index + fits)) {
        layout.draw(part.value, margin, y, part.style);
        y -= part.style.lead;
      }
      if (first) {
        cells.forEach((cell, offset) => {
          if (!cell) return;
          const column = columns[offset + 1];
          const x = positions[offset + 1] + (column.align === "left" ? padding : 0);
          layout.draw(cell.text, x, top, cell.style, column.align, column.width - (column.align === "left" ? padding : 0));
        });
        if (line.free) {
          const amount = columns.length - 1;
          layout.draw(layout.clean(vocab.free), positions[amount], top - layout.body.lead, layout.small, "right", columns[amount].width);
        }
      }
      layout.y -= Math.max(needed, used) + 8;
      layout.ruleAt(layout.y + 3);
      index += fits;
      first = false;
      rowsOnPage += 1;
    }
  });
}

function totals(layout: Layout, view: InvoiceView, lang: Lang) {
  if (view.totals.length === 0) return;
  const width = 270;
  const x = pageWidth - margin - width;
  const valueWidth = 110;
  section(layout, vocabulary[lang].sections.totals, layout.body.lead * 2);
  let wasAfter = false;
  for (const row of view.totals) {
    const style = row.total ? layout.style(layout.strong, { size: 11, lead: 16 }) : row.after ? layout.small : layout.body;
    const label = layout.wrap(row.label, style, width - valueWidth - 8);
    const value = layout.fit(row.value, style, valueWidth);
    const extra = row.total ? 6 : row.after && !wasAfter ? 8 : 0;
    const height = label.length * style.lead + extra;
    layout.room(height);
    if (row.total) {
      layout.ruleAt(layout.y - 1, x, width);
      layout.y -= 6;
    } else if (extra) {
      layout.y -= extra;
    }
    layout.lines(label, x, layout.y, style);
    layout.draw(value.text, x + width - valueWidth, layout.y, value.style, "right", valueWidth);
    layout.y -= label.length * style.lead;
    wasAfter = row.after;
  }
}

function payments(layout: Layout, view: InvoiceView, lang: Lang) {
  if (view.payments.length === 0) return;
  section(layout, vocabulary[lang].sections.payments, 40);
  view.payments.forEach((payment, index) => {
    if (index > 0) layout.y -= 8;
    layout.room(layout.strong.lead * 3);
    layout.draw(layout.clean(payment.title), margin, layout.y, layout.strong);
    layout.y -= layout.strong.lead + 2;
    fieldList(layout, payment.fields);
    for (const document of payment.documents) {
      layout.y -= 4;
      layout.room(layout.strong.lead * 3);
      layout.draw(layout.clean(document.title), margin + 12, layout.y, layout.strong);
      layout.y -= layout.strong.lead;
      fieldList(layout, document.fields, 12);
    }
  });
}

function notes(layout: Layout, view: InvoiceView, lang: Lang) {
  if (view.notes.length === 0) return;
  section(layout, vocabulary[lang].sections.notes, layout.body.lead * 2);
  for (const note of view.notes) {
    for (const line of layout.wrap(note, layout.body, contentWidth)) {
      layout.room(layout.body.lead);
      layout.draw(line, margin, layout.y, layout.body);
      layout.y -= layout.body.lead;
    }
    layout.y -= 4;
  }
}

export async function invoicePdf(invoice: Invoice, lang: Lang, locale: string) {
  const document = await newPdf();
  const [regular, bold] = await Promise.all([
    document.embedFont(StandardFonts.Helvetica),
    document.embedFont(StandardFonts.HelveticaBold),
  ]);
  const charset = charsetOf(regular);
  const printable = (text: string) => canPrint(text, charset);
  const view = invoiceView(invoice, lang, locale, { printable });
  const vocab = vocabulary[lang];
  const layout = new Layout(document, regular, bold, charset);
  document.setTitle(layout.clean(view.title));
  document.setLanguage(locale);

  layout.addPage();
  const title = layout.wrap(view.title, layout.style(layout.strong, { size: 17 }), contentWidth);
  layout.y -= layout.lines(title, margin, layout.y, layout.style(layout.strong, { size: 17, lead: 22 }));
  layout.y -= 2;
  layout.y -= layout.lines(layout.wrap(view.origin, layout.body, contentWidth), margin, layout.y, layout.style(layout.body, { color: muted }));
  if (view.status) {
    const style = layout.style(layout.strong, { color: view.status.ok ? good : bad });
    layout.y -= 4;
    layout.y -= layout.lines(layout.wrap(view.status.text, style, contentWidth), margin, layout.y, style);
  }
  if (view.warning) {
    const style = layout.style(layout.strong, { color: bad });
    layout.y -= 4;
    layout.y -= layout.lines(layout.wrap(view.warning, style, contentWidth), margin, layout.y, style);
  }
  layout.y -= 14;
  facts(layout, view.facts);
  parties(layout, view);
  items(layout, view, lang);
  totals(layout, view, lang);
  fieldsSection(layout, vocab.sections.payment, view.terms);
  payments(layout, view, lang);
  fieldsSection(layout, vocab.sections.references, view.references);
  notes(layout, view, lang);
  fieldsSection(layout, vocab.sections.ids, view.ids);
  layout.footer(vocab.footer, vocab.page);
  return document.save();
}

export type ReportEntry = { invoice: Invoice; receipt?: Receipt };

export type ReportTexts = {
  overview: string;
  date: string;
  party: string;
  taxId: string;
  reportFooter: string;
  outcome: (status: Receipt["status"], authority: Receipt["authority"]) => string;
  noAnswer: (authority: Receipt["authority"]) => string;
};

type ReportColumn = { label: string; width: number; align: "left" | "right" };

type ReportCell = { text: string; style?: Style };

function clip(layout: Layout, text: string, style: Style, width: number) {
  const clean = layout.clean(text);
  if (layout.width(clean, style) <= width) return clean;
  let cut = clean;
  while (cut.length > 1 && layout.width(`${cut}…`, style) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function reportTable(layout: Layout, columns: ReportColumn[], rows: ReportCell[][], style: Style) {
  const padding = 6;
  let left = margin;
  const positions = columns.map((column) => {
    const position = left;
    left += column.width;
    return position;
  });
  const place = (index: number) => {
    const column = columns[index];
    const inset = column.align === "left" && index > 0 ? padding : 0;
    return { x: positions[index] + inset, width: column.width - inset - (column.align === "left" ? padding : 0) };
  };
  const header = () => {
    columns.forEach((column, index) => {
      const { x, width } = place(index);
      const label = clip(layout, column.label, layout.label, width);
      layout.draw(label, x, layout.y, layout.label, column.align, column.align === "right" ? column.width : width);
    });
    layout.y -= layout.label.lead + 4;
    layout.ruleAt(layout.y + 2);
  };
  const height = style.lead + 5;
  layout.room(layout.label.lead + 4 + height * 2);
  header();
  for (const row of rows) {
    if (layout.y - height < bottom) {
      layout.addPage();
      header();
    }
    const top = layout.y - 3;
    row.forEach((cell, index) => {
      const column = columns[index];
      const cellStyle = cell.style ?? style;
      const { x, width } = place(index);
      layout.draw(clip(layout, cell.text, cellStyle, width), x, top, cellStyle, column.align, column.align === "right" ? column.width : width);
    });
    layout.y -= height;
    layout.ruleAt(layout.y + 2);
  }
}

export async function batchPdf(
  entries: ReportEntry[],
  own: string | undefined,
  lang: Lang,
  locale: string,
  report: { title: string; period?: string; texts: ReportTexts },
) {
  const document = await newPdf();
  const [regular, bold] = await Promise.all([
    document.embedFont(StandardFonts.Helvetica),
    document.embedFont(StandardFonts.HelveticaBold),
  ]);
  const charset = charsetOf(regular);
  const printable = (text: string) => canPrint(text, charset);
  const vocab = vocabulary[lang];
  const { texts } = report;
  const layout = new Layout(document, regular, bold, charset);
  const amount = (value: number | undefined, currency: string) => (value === undefined ? "" : money(value, currency, locale, printable));
  const row = layout.style(layout.body, { size: 8.5, lead: 11 });
  const strongRow = layout.style(row, { font: bold });
  document.setTitle(layout.clean(report.title));
  document.setLanguage(locale);

  layout.addPage();
  const titleStyle = layout.style(layout.strong, { size: 17, lead: 22 });
  layout.y -= layout.lines(layout.wrap(report.title, titleStyle, contentWidth), margin, layout.y, titleStyle);
  const issuer = entries
    .map(({ invoice }) => [invoice.seller, invoice.buyer].find((party) => own !== undefined && party.taxId?.value === own))
    .find(Boolean);
  const subtitle = [issuer?.name, issuer?.taxId ? [issuer.taxId.scheme, issuer.taxId.value].filter(Boolean).join(" ") : undefined, report.period]
    .filter(Boolean)
    .join(" · ");
  if (subtitle) {
    layout.y -= 2;
    layout.y -= layout.lines(layout.wrap(subtitle, layout.body, contentWidth), margin, layout.y, layout.style(layout.body, { color: muted }));
  }

  const summary = batchSummary(entries.map(({ invoice }) => invoice));
  section(layout, texts.overview, layout.body.lead * 3);
  reportTable(
    layout,
    [
      { label: vocab.columns.type, width: contentWidth - 56 - 92 * 2 - 96, align: "left" },
      { label: vocab.quantity, width: 56, align: "right" },
      { label: vocab.columns.subtotal, width: 92, align: "right" },
      { label: vocab.columns.taxes, width: 92, align: "right" },
      { label: vocab.columns.total, width: 96, align: "right" },
    ],
    summary.groups.map((group) => [
      { text: documentName(group.invoice, lang) },
      { text: group.count.toLocaleString(locale) },
      { text: amount(group.subtotal, group.invoice.currency) },
      { text: amount(group.taxes, group.invoice.currency) },
      { text: amount(group.total, group.invoice.currency), style: layout.strong },
    ]),
    layout.body,
  );

  const answers = entries.some((entry) => entry.receipt);
  const authority = entries.find((entry) => entry.receipt)?.receipt?.authority ?? "SUNAT";
  const fit = (values: string[], least: number, most: number) =>
    Math.min(most, Math.max(least, ...values.map((value) => Math.ceil(layout.width(layout.clean(value), row)) + 12)));
  const numberWidth = fit(entries.map(({ invoice }) => invoice.number ?? ""), 70, 104);
  const taxIdWidth = fit(entries.map(({ invoice }) => otherParty(invoice, own).taxId?.value ?? ""), 64, 96);
  const fixed = numberWidth + 66 + taxIdWidth + 78 + (answers ? 72 : 0);
  const columns: ReportColumn[] = [
    { label: vocab.columns.number, width: numberWidth, align: "left" },
    { label: texts.date, width: 66, align: "left" },
    { label: texts.party, width: contentWidth - fixed, align: "left" },
    { label: texts.taxId, width: taxIdWidth, align: "left" },
    { label: vocab.columns.total, width: 78, align: "right" },
    ...(answers ? [{ label: authority, width: 72, align: "left" } as ReportColumn] : []),
  ];
  for (const group of summary.groups) {
    const members = entries.filter(({ invoice }) => groupKey(invoice) === group.key);
    section(layout, `${documentName(group.invoice, lang)} · ${group.count.toLocaleString(locale)}`, layout.label.lead + row.lead * 3);
    reportTable(
      layout,
      columns,
      members.map(({ invoice, receipt }) => {
        const party = otherParty(invoice, own);
        const status: ReportCell[] = answers
          ? [
              receipt
                ? {
                    text: texts.outcome(receipt.status, receipt.authority),
                    style: layout.style(row, { color: receipt.status === "rejected" ? bad : ink }),
                  }
                : { text: texts.noAnswer(authority), style: layout.style(row, { color: muted }) },
            ]
          : [];
        return [
          { text: invoice.number ?? "" },
          { text: invoice.issued ? formatDate(invoice.issued, locale, "medium") : "" },
          { text: party.name ?? "" },
          { text: party.taxId?.value ?? "" },
          { text: amount(documentTotal(invoice), invoice.currency), style: strongRow },
          ...status,
        ];
      }),
      row,
    );
  }
  layout.footer(texts.reportFooter, vocab.page);
  return document.save();
}
