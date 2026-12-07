import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type Cell = string | number | undefined;

export type ColumnKind = "text" | "number" | "money" | "date";

export type Column = { header: string; kind: ColumnKind; width: number };

export type Sheet = { name: string; columns: Column[]; rows: Cell[][] };

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const maxText = 32767;

const styles: Record<ColumnKind | "header", number> = { text: 0, number: 0, header: 1, money: 2, date: 3 };

const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export function escapeXml(text: string) {
  return text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[&<>"]/g, (character) =>
      character === "&" ? "&amp;" : character === "<" ? "&lt;" : character === ">" ? "&gt;" : "&quot;",
    );
}

export function columnName(index: number) {
  let name = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  }
  return name;
}

function cell(value: Cell, reference: string, style: number) {
  const styled = style ? ` s="${style}"` : "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? `<c r="${reference}"${styled}><v>${value}</v></c>` : "";
  }
  if (!value) return "";
  const text = escapeXml(value.length > maxText ? value.slice(0, maxText) : value);
  return `<c r="${reference}"${styled} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function worksheet(sheet: Sheet) {
  const widths = sheet.columns
    .map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`)
    .join("");
  const head = sheet.columns.map((column, index) => cell(column.header, `${columnName(index)}1`, styles.header)).join("");
  const body = sheet.rows
    .map((row, rowIndex) => {
      const number = rowIndex + 2;
      const cells = sheet.columns
        .map((column, index) => {
          const value = row[index];
          const style = typeof value === "number" ? styles[column.kind] : styles.text;
          return cell(value, `${columnName(index)}${number}`, style);
        })
        .join("");
      return `<row r="${number}">${cells}</row>`;
    })
    .join("");
  return (
    `${header}<worksheet xmlns="${main}">` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${widths}</cols>` +
    `<sheetData><row r="1">${head}</row>${body}</sheetData>` +
    "</worksheet>"
  );
}

const stylesheet =
  `${header}<styleSheet xmlns="${main}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00####"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";

export function sheetName(name: string, taken: Set<string>) {
  const base = name.replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Sheet";
  let candidate = base;
  for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
    const suffix = ` (${copy})`;
    candidate = `${base.slice(0, 31 - suffix.length).trimEnd()}${suffix}`;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}

export function writeXlsx(sheets: Sheet[]) {
  const taken = new Set<string>();
  const names = sheets.map((sheet) => sheetName(sheet.name, taken));
  const contentTypes =
    `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets
      .map(
        (_, index) =>
          `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      )
      .join("") +
    "</Types>";
  const rootRelationships =
    `${header}<Relationships xmlns="${packageRelationships}">` +
    `<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/>` +
    "</Relationships>";
  const workbook =
    `${header}<workbook xmlns="${main}" xmlns:r="${relationships}"><sheets>` +
    names.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("") +
    "</sheets></workbook>";
  const workbookRelationships =
    `${header}<Relationships xmlns="${packageRelationships}">` +
    sheets
      .map(
        (_, index) =>
          `<Relationship Id="rId${index + 1}" Type="${relationships}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
      )
      .join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="${relationships}/styles" Target="styles.xml"/>` +
    "</Relationships>";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(rootRelationships),
    "xl/workbook.xml": strToU8(workbook),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelationships),
    "xl/styles.xml": strToU8(stylesheet),
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheet(sheet));
  });
  return zipSync(files);
}

export type ParsedSheet = { name: string; rows: string[][] };

function decodeXmlEntities(text: string) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
    if (entity === "amp") return "&";
    if (entity === "lt") return "<";
    if (entity === "gt") return ">";
    if (entity === "quot") return '"';
    if (entity === "apos") return "'";
    if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    return `&${entity};`;
  });
}

function columnIndexFromRef(ref: string) {
  const letters = ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? "";
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

function parseSharedStrings(xml: string) {
  const strings: string[] = [];
  for (const match of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const inner = match[1];
    const parts = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXmlEntities(m[1]));
    strings.push(parts.join(""));
  }
  return strings;
}

function parseWorksheetXml(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] ?? "";
      const ref = attrs.match(/\br="([^"]+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const col = ref ? columnIndexFromRef(ref) : row.length;
      while (row.length < col) row.push("");

      let value = "";
      if (type === "inlineStr") {
        value = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXmlEntities(m[1])).join("");
      } else {
        const raw = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "";
        if (type === "s") {
          const idx = Number.parseInt(raw, 10);
          value = Number.isFinite(idx) ? (shared[idx] ?? "") : "";
        } else if (type === "b") {
          value = raw === "1" ? "TRUE" : "FALSE";
        } else {
          value = decodeXmlEntities(raw);
        }
      }
      row[col] = value;
    }
    if (row.some((cell) => cell !== "")) rows.push(row);
  }
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return rows.map((row) => (row.length < width ? [...row, ...Array<string>(width - row.length).fill("")] : row));
}

export function isZipBytes(bytes: Uint8Array) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export function readXlsx(bytes: Uint8Array): ParsedSheet[] {
  const archive = unzipSync(bytes);
  const textOf = (path: string) => {
    const key = Object.keys(archive).find((entry) => entry.toLowerCase() === path.toLowerCase());
    return key ? strFromU8(archive[key]) : undefined;
  };

  const sharedXml = textOf("xl/sharedStrings.xml");
  const shared = sharedXml ? parseSharedStrings(sharedXml) : [];
  const workbookXml = textOf("xl/workbook.xml") ?? "";
  const relsXml = textOf("xl/_rels/workbook.xml.rels") ?? "";

  const relTargets = new Map<string, string>();
  for (const rel of relsXml.matchAll(/<Relationship\b([^>]+)\/?>/g)) {
    const attrs = rel[1];
    const id = attrs.match(/\bId="([^"]+)"/)?.[1];
    const target = attrs.match(/\bTarget="([^"]+)"/)?.[1];
    if (id && target) {
      const normalized = target.startsWith("/") ? target.slice(1) : target.startsWith("xl/") ? target : `xl/${target}`;
      relTargets.set(id, normalized);
    }
  }

  const sheets: ParsedSheet[] = [];
  for (const sheetTag of workbookXml.matchAll(/<sheet\b([^>]+)\/?>/g)) {
    const attrs = sheetTag[1];
    const name = decodeXmlEntities(attrs.match(/\bname="([^"]+)"/)?.[1] ?? `Sheet ${sheets.length + 1}`);
    const relId = attrs.match(/\br:id="([^"]+)"/)?.[1];
    const target = (relId && relTargets.get(relId)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const xml = textOf(target);
    if (xml) sheets.push({ name, rows: parseWorksheetXml(xml, shared) });
  }

  if (sheets.length === 0) {
    const fallbackKeys = Object.keys(archive)
      .filter((key) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(key))
      .sort();
    fallbackKeys.forEach((key, index) => {
      sheets.push({ name: `Sheet ${index + 1}`, rows: parseWorksheetXml(strFromU8(archive[key]), shared) });
    });
  }

  return sheets;
}

export function tableXlsx(name: string, headers: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]) {
  const sample = rows.slice(0, 200);
  const columns = headers.map((header, index): Column => {
    const width = sample.reduce((widest, row) => Math.max(widest, String(row[index] ?? "").length), header.length);
    return { header, kind: "text", width: Math.min(48, Math.max(12, width + 2)) };
  });
  const bytes = writeXlsx([{ name, columns, rows: rows.map((row) => row.map((cell) => cell ?? undefined)) }]);
  return new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
