import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type NumberCell = { value: number; format: string };

export type Cell = string | number | NumberCell | undefined;

export type ColumnKind = "text" | "number" | "money" | "date";

export type Column = { header: string; kind: ColumnKind; width: number };

export type Sheet = { name: string; columns: Column[]; rows: Cell[][] };

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const maxText = 32767;

const styles: Record<ColumnKind | "header", number> = { text: 0, number: 0, header: 1, money: 2, date: 3 };

const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export const builtinFormats: Record<number, string> = {
  0: "General",
  1: "0",
  2: "0.00",
  3: "#,##0",
  4: "#,##0.00",
  5: "#,##0;(#,##0)",
  6: "#,##0;[Red](#,##0)",
  7: "#,##0.00;(#,##0.00)",
  8: "#,##0.00;[Red](#,##0.00)",
  9: "0%",
  10: "0.00%",
  11: "0.00E+00",
  12: "# ?/?",
  13: "# ??/??",
  14: "mm-dd-yy",
  15: "d-mmm-yy",
  16: "d-mmm",
  17: "mmm-yy",
  18: "h:mm AM/PM",
  19: "h:mm:ss AM/PM",
  20: "h:mm",
  21: "h:mm:ss",
  22: "m/d/yy h:mm",
  37: "#,##0 ;(#,##0)",
  38: "#,##0 ;[Red](#,##0)",
  39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;[Red](#,##0.00)",
  41: '_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)',
  42: '_("$"* #,##0_);_("$"* \\(#,##0\\);_("$"* "-"_);_(@_)',
  43: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',
  44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)',
  45: "mm:ss",
  46: "[h]:mm:ss",
  47: "mm:ss.0",
  48: "##0.0E+0",
  49: "@",
};

const builtinIds = new Map(Object.entries(builtinFormats).map(([id, code]) => [code, Number(id)]));

const localeDateFormats = new Set([builtinFormats[14], builtinFormats[22]]);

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
  if (typeof value === "object") {
    return Number.isFinite(value.value) ? `<c r="${reference}"${styled}><v>${value.value}</v></c>` : "";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? `<c r="${reference}"${styled}><v>${value}</v></c>` : "";
  }
  if (!value) return "";
  const text = escapeXml(value.length > maxText ? value.slice(0, maxText) : value);
  return `<c r="${reference}"${styled} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function worksheet(sheet: Sheet, formatStyles: Map<string, number>) {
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
          const style =
            typeof value === "object" ? (formatStyles.get(value.format) ?? 0) : typeof value === "number" ? styles[column.kind] : styles.text;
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

function stylesheet(formats: string[]) {
  const custom = formats.filter((code) => !builtinIds.has(code));
  const customIds = new Map(custom.map((code, index) => [code, 166 + index]));
  return (
    `${header}<styleSheet xmlns="${main}">` +
    `<numFmts count="${2 + custom.length}"><numFmt numFmtId="164" formatCode="#,##0.00####"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/>` +
    custom.map((code) => `<numFmt numFmtId="${customIds.get(code)}" formatCode="${escapeXml(code)}"/>`).join("") +
    "</numFmts>" +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${4 + formats.length}">` +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    formats
      .map((code) => `<xf numFmtId="${builtinIds.get(code) ?? customIds.get(code)}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`)
      .join("") +
    "</cellXfs>" +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    "</styleSheet>"
  );
}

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
  const formatStyles = new Map<string, number>();
  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      for (const value of row) {
        if (typeof value === "object" && !formatStyles.has(value.format)) formatStyles.set(value.format, 4 + formatStyles.size);
      }
    }
  }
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
    "xl/styles.xml": strToU8(stylesheet([...formatStyles.keys()])),
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheet(sheet, formatStyles));
  });
  return zipSync(files);
}

export type ParsedSheet = { name: string; rows: string[][] };

export type BookCell =
  | { type: "number"; value: number; format: string; raw: string }
  | { type: "text"; value: string }
  | { type: "boolean"; value: boolean }
  | { type: "error"; value: string }
  | { type: "formula"; value: string };

export type BookSheet = { name: string; rows: (BookCell | null)[][] };

export type Book = { sheets: BookSheet[]; date1904: boolean };

export function decodeXmlEntities(text: string) {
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

function decodeText(text: string) {
  return decodeXmlEntities(text).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

const spreadsheetNamespaces = new Set(["http://schemas.openxmlformats.org/spreadsheetml/2006/main", "http://purl.oclc.org/ooxml/spreadsheetml/main"]);

export function unprefixed(xml: string) {
  const prefixes = new Set<string>();
  for (const [, prefix, double, single] of xml.matchAll(/\sxmlns:([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    if (spreadsheetNamespaces.has(double ?? single ?? "")) prefixes.add(prefix);
  }
  if (prefixes.size === 0) return xml;
  return xml.replace(/<(\/?)([^\s/>:]+):/g, (tag, slash: string, prefix: string) => (prefixes.has(prefix) ? `<${slash}` : tag));
}

export function attribute(attributes: string, name: string) {
  const match = new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)')`).exec(attributes);
  return match ? decodeXmlEntities(match[1] ?? match[2] ?? "") : undefined;
}

function runText(xml: string) {
  return [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
    .map((match) => decodeText(match[1] ?? ""))
    .join("");
}

export function columnIndexFromRef(ref: string) {
  const letters = ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? "";
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

export function parseSharedStrings(xml: string) {
  return [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((match) => runText(match[1] ?? ""));
}

function parseFormats(xml: string) {
  const custom = new Map<number, string>();
  for (const match of xml.matchAll(/<numFmt\b([^>]*?)\/?>/g)) {
    const id = Number(attribute(match[1], "numFmtId"));
    const code = attribute(match[1], "formatCode");
    if (Number.isFinite(id) && code !== undefined) custom.set(id, code);
  }
  const list = /<cellXfs\b[^>]*?(?:\/>|>([\s\S]*?)<\/cellXfs>)/.exec(xml)?.[1] ?? "";
  return [...list.matchAll(/<xf\b([^>]*?)\/?>/g)].map((match) => {
    const id = Number(attribute(match[1], "numFmtId") ?? 0);
    return custom.get(id) ?? builtinFormats[id] ?? "General";
  });
}

const isoCell = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/;

export function readCell(attributes: string, body: string, shared: string[], formats: string[], date1904: boolean): BookCell | null {
  const type = attribute(attributes, "t") ?? "n";
  if (type === "inlineStr") {
    const text = runText(body);
    return text === "" ? null : { type: "text", value: text };
  }
  const raw = /<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/.exec(body)?.[1];
  if (raw === undefined || raw === "") {
    const formula = /<f\b[^>]*?(?:\/>|>([\s\S]*?)<\/f>)/.exec(body)?.[1];
    return formula ? { type: "formula", value: `=${decodeXmlEntities(formula)}` } : null;
  }
  if (type === "s") {
    const text = shared[Number.parseInt(raw, 10)] ?? "";
    return text === "" ? null : { type: "text", value: text };
  }
  if (type === "b") return { type: "boolean", value: raw.trim() === "1" || raw.trim().toLowerCase() === "true" };
  if (type === "e") return { type: "error", value: decodeXmlEntities(raw) };
  if (type === "str") return { type: "text", value: decodeText(raw) };
  const format = formats[Number(attribute(attributes, "s") ?? 0)] ?? "General";
  if (type === "d") {
    const iso = isoCell.exec(raw.trim());
    if (!iso) return { type: "text", value: decodeText(raw) };
    const [year, month, day, hour, minute, second] = iso.slice(1).map((part) => Number(part ?? 0));
    const time = iso[4] !== undefined;
    const fallback = time ? "yyyy-mm-dd hh:mm:ss" : "yyyy-mm-dd";
    return {
      type: "number",
      value: serialOf({ year, month, day, hour, minute, second }, date1904),
      format: format === "General" ? fallback : format,
      raw,
    };
  }
  const value = Number(raw);
  return Number.isFinite(value) ? { type: "number", value, format, raw } : { type: "text", value: decodeText(raw) };
}

function parseWorksheet(xml: string, shared: string[], formats: string[], date1904: boolean) {
  const rows: (BookCell | null)[][] = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row: (BookCell | null)[] = [];
    for (const cellMatch of (rowMatch[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attribute(cellMatch[1], "r");
      const column = ref ? columnIndexFromRef(ref) : row.length;
      while (row.length < column) row.push(null);
      row[column] = readCell(cellMatch[1], cellMatch[2] ?? "", shared, formats, date1904);
    }
    if (row.some((value) => value !== null)) rows.push(row);
  }
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  for (const row of rows) while (row.length < width) row.push(null);
  return rows;
}

export function isZipBytes(bytes: Uint8Array) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export type TableFileKind = "xlsx" | "text" | "legacy" | "protected" | "unsupported";

const oleSignature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const markup = /^\s*<(?:!doctype\s+html|html|table|\?xml[\s\S]*<workbook\b[^>]*urn:schemas-microsoft-com:office:spreadsheet)/i;

function containsUtf16(bytes: Uint8Array, text: string) {
  const needle = Array.from(text, (char) => char.charCodeAt(0));
  const last = bytes.length - needle.length * 2;
  for (let at = bytes.indexOf(needle[0]); at !== -1 && at <= last; at = bytes.indexOf(needle[0], at + 1)) {
    if (needle.every((code, index) => bytes[at + index * 2] === code && bytes[at + index * 2 + 1] === 0)) return true;
  }
  return false;
}

export function sniffTableFile(bytes: Uint8Array, fileName: string): TableFileKind {
  if (oleSignature.every((byte, index) => bytes[index] === byte)) return containsUtf16(bytes, "EncryptedPackage") ? "protected" : "legacy";
  if (isZipBytes(bytes)) return "xlsx";
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  if (!utf16 && bytes.subarray(0, 8192).includes(0)) return "unsupported";
  const start = new TextDecoder(utf16 ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8").decode(bytes.subarray(0, 4096));
  if (markup.test(start.replace(/^\ufeff/, ""))) return /\.xls$/i.test(fileName) ? "legacy" : "unsupported";
  return "text";
}

export function readWorkbook(bytes: Uint8Array): Book {
  const archive = unzipSync(bytes);
  const textOf = (path: string) => {
    const key = Object.keys(archive).find((entry) => entry.toLowerCase() === path.toLowerCase());
    return key ? unprefixed(strFromU8(archive[key])) : undefined;
  };

  const sharedXml = textOf("xl/sharedStrings.xml");
  const shared = sharedXml ? parseSharedStrings(sharedXml) : [];
  const formats = parseFormats(textOf("xl/styles.xml") ?? "");
  const workbookXml = textOf("xl/workbook.xml") ?? "";
  const date1904 = /<workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(workbookXml);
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

  const sheets: BookSheet[] = [];
  for (const sheetTag of workbookXml.matchAll(/<sheet\b([^>]+)\/?>/g)) {
    const attrs = sheetTag[1];
    const name = decodeXmlEntities(attrs.match(/\bname="([^"]+)"/)?.[1] ?? `Sheet ${sheets.length + 1}`);
    const relId = attrs.match(/\br:id="([^"]+)"/)?.[1];
    const target = (relId && relTargets.get(relId)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const xml = textOf(target);
    if (xml) sheets.push({ name, rows: parseWorksheet(xml, shared, formats, date1904) });
  }

  if (sheets.length === 0) {
    const fallbackKeys = Object.keys(archive)
      .filter((key) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(key))
      .sort();
    fallbackKeys.forEach((key, index) => {
      sheets.push({ name: `Sheet ${index + 1}`, rows: parseWorksheet(textOf(key) ?? "", shared, formats, date1904) });
    });
  }

  return { sheets, date1904 };
}

function rawText(value: BookCell | null) {
  if (!value || value.type === "formula") return "";
  if (value.type === "number") return value.raw;
  if (value.type === "boolean") return value.value ? "TRUE" : "FALSE";
  return value.value;
}

export function readXlsx(bytes: Uint8Array): ParsedSheet[] {
  return readWorkbook(bytes).sheets.map((sheet) => {
    const rows = sheet.rows.map((row) => row.map(rawText)).filter((row) => row.some((text) => text !== ""));
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    return { name: sheet.name, rows: rows.map((row) => (row.length < width ? [...row, ...Array<string>(width - row.length).fill("")] : row)) };
  });
}

export type Moment = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const dayMs = 86_400_000;

function utcDay(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

export function serialOf(moment: Moment, date1904 = false) {
  const days = Math.round((utcDay(moment.year, moment.month, moment.day) - (date1904 ? utcDay(1904, 1, 1) : utcDay(1899, 12, 30))) / dayMs);
  const adjusted = !date1904 && days < 61 ? days - 1 : days;
  return adjusted + (moment.hour * 3600 + moment.minute * 60 + moment.second) / 86400;
}

export function momentOf(serial: number, date1904 = false): Moment {
  let days = Math.floor(serial);
  let seconds = Math.round((serial - days) * 86400);
  if (seconds >= 86400) {
    days += 1;
    seconds -= 86400;
  }
  const base = date1904 ? utcDay(1904, 1, 1) : days < 60 ? utcDay(1899, 12, 31) : utcDay(1899, 12, 30);
  const date = new Date(base + days * dayMs);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: Math.floor(seconds / 3600),
    minute: Math.floor((seconds % 3600) / 60),
    second: seconds % 60,
  };
}

type Token =
  | { kind: "literal"; text: string }
  | { kind: "digit"; char: string }
  | { kind: "point" }
  | { kind: "comma" }
  | { kind: "percent" }
  | { kind: "exponent"; sign: string }
  | { kind: "date"; text: string }
  | { kind: "elapsed"; unit: string; width: number }
  | { kind: "ampm"; text: string }
  | { kind: "fraction"; width: number }
  | { kind: "at" };

type FormatSection = { tokens: Token[]; general: boolean; empty: boolean };

function splitSections(format: string) {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  let bracket = false;
  for (let index = 0; index < format.length; index += 1) {
    const character = format[index];
    if (character === "\\" && !quoted) {
      current += character + (format[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (character === '"') quoted = !quoted;
    else if (!quoted && character === "[") bracket = true;
    else if (!quoted && character === "]") bracket = false;
    else if (!quoted && !bracket && character === ";") {
      parts.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  parts.push(current);
  return parts;
}

function tokenize(section: string): Token[] {
  const tokens: Token[] = [];
  const literal = (text: string) => {
    const last = tokens.at(-1);
    if (last?.kind === "literal") last.text += text;
    else tokens.push({ kind: "literal", text });
  };
  let index = 0;
  while (index < section.length) {
    const character = section[index];
    const lower = character.toLowerCase();
    if (character === '"') {
      const end = section.indexOf('"', index + 1);
      const stop = end < 0 ? section.length : end;
      literal(section.slice(index + 1, stop));
      index = stop + 1;
    } else if (character === "\\") {
      literal(section[index + 1] ?? "");
      index += 2;
    } else if (character === "_" || character === "*") {
      index += 2;
    } else if (character === "[") {
      const end = section.indexOf("]", index);
      const inner = end < 0 ? section.slice(index + 1) : section.slice(index + 1, end);
      index = end < 0 ? section.length : end + 1;
      if (inner.startsWith("$")) {
        const symbol = inner.slice(1).split("-")[0];
        if (symbol) literal(symbol);
      } else if (/^(?:h+|m+|s+)$/i.test(inner)) {
        tokens.push({ kind: "elapsed", unit: inner[0].toLowerCase(), width: inner.length });
      }
    } else if (/^am\/pm/i.test(section.slice(index, index + 5))) {
      tokens.push({ kind: "ampm", text: section.slice(index, index + 5) });
      index += 5;
    } else if (/^a\/p/i.test(section.slice(index, index + 3))) {
      tokens.push({ kind: "ampm", text: section.slice(index, index + 3) });
      index += 3;
    } else if ("ymdhs".includes(lower)) {
      let end = index;
      while (end < section.length && section[end].toLowerCase() === lower) end += 1;
      tokens.push({ kind: "date", text: section.slice(index, end).toLowerCase() });
      index = end;
    } else if (character === "0" || character === "#" || character === "?") {
      tokens.push({ kind: "digit", char: character });
      index += 1;
    } else if (character === ".") {
      const previous = tokens.findLast((token) => token.kind !== "literal");
      const seconds = (previous?.kind === "date" && previous.text.startsWith("s")) || (previous?.kind === "elapsed" && previous.unit === "s");
      if (seconds && section[index + 1] === "0") {
        let end = index + 1;
        while (section[end] === "0") end += 1;
        tokens.push({ kind: "fraction", width: end - index - 1 });
        index = end;
      } else {
        tokens.push({ kind: "point" });
        index += 1;
      }
    } else if (character === ",") {
      tokens.push({ kind: "comma" });
      index += 1;
    } else if (character === "%") {
      tokens.push({ kind: "percent" });
      index += 1;
    } else if ((character === "E" || character === "e") && (section[index + 1] === "+" || section[index + 1] === "-")) {
      tokens.push({ kind: "exponent", sign: section[index + 1] });
      index += 2;
    } else if (character === "@") {
      tokens.push({ kind: "at" });
      index += 1;
    } else {
      literal(character);
      index += 1;
    }
  }
  return tokens;
}

const parsedFormats = new Map<string, FormatSection[]>();

function formatSections(format: string) {
  let found = parsedFormats.get(format);
  if (!found) {
    found = splitSections(format).map((section) => ({
      tokens: tokenize(section),
      general: /^\s*general\s*$/i.test(section),
      empty: section === "",
    }));
    parsedFormats.set(format, found);
  }
  return found;
}

const isTimeToken = (token: Token) =>
  token.kind === "elapsed" || token.kind === "ampm" || token.kind === "fraction" || (token.kind === "date" && (token.text[0] === "h" || token.text[0] === "s"));

function minuteAt(tokens: Token[], index: number) {
  const before = tokens.slice(0, index).findLast((token) => token.kind === "date" || token.kind === "elapsed");
  const after = tokens.slice(index + 1).find((token) => token.kind === "date" || token.kind === "elapsed");
  const hour = before && ((before.kind === "date" && before.text[0] === "h") || (before.kind === "elapsed" && before.unit === "h"));
  const second = after && ((after.kind === "date" && after.text[0] === "s") || (after.kind === "elapsed" && after.unit === "s"));
  return Boolean(hour || second);
}

export type FormatKind = "general" | "number" | "date" | "datetime" | "time" | "text";

const formatKinds = new Map<string, FormatKind>();

export function formatKind(format: string): FormatKind {
  let kind = formatKinds.get(format);
  if (kind) return kind;
  const [first] = formatSections(format);
  const tokens = first.tokens;
  const dates = tokens.some((token, index) => token.kind === "date" && !(token.text[0] === "m" && minuteAt(tokens, index)) && !isTimeToken(token));
  const times = tokens.some((token, index) => isTimeToken(token) || (token.kind === "date" && token.text[0] === "m" && minuteAt(tokens, index)));
  if (first.general) kind = "general";
  else if (dates && times) kind = "datetime";
  else if (dates) kind = "date";
  else if (times) kind = "time";
  else if (tokens.some((token) => token.kind === "digit")) kind = "number";
  else kind = tokens.some((token) => token.kind === "at") ? "text" : "general";
  formatKinds.set(format, kind);
  return kind;
}

type Symbols = { decimal: string; group: string; months: string[]; shortMonths: string[]; days: string[]; shortDays: string[] };

const localeSymbols = new Map<string, Symbols>();

function symbolsOf(locale: string) {
  let found = localeSymbols.get(locale);
  if (!found) {
    const parts = new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(1234567.5);
    const names = (options: Intl.DateTimeFormatOptions, type: "month" | "weekday", count: number, at: (index: number) => number) => {
      const format = new Intl.DateTimeFormat(locale, { ...options, day: "numeric", timeZone: "UTC" });
      return Array.from({ length: count }, (_, index) =>
        (format.formatToParts(at(index)).find((part) => part.type === type)?.value ?? "").replace(/\.$/, ""),
      );
    };
    found = {
      decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
      group: parts.find((part) => part.type === "group")?.value ?? ",",
      months: names({ month: "long" }, "month", 12, (index) => Date.UTC(2021, index, 1)),
      shortMonths: names({ month: "short" }, "month", 12, (index) => Date.UTC(2021, index, 1)),
      days: names({ weekday: "long" }, "weekday", 7, (index) => Date.UTC(2021, 0, 3 + index)),
      shortDays: names({ weekday: "short" }, "weekday", 7, (index) => Date.UTC(2021, 0, 3 + index)),
    };
    localeSymbols.set(locale, found);
  }
  return found;
}

function generalNumber(value: number, locale: string) {
  if (value === 0) return "0";
  const { decimal } = symbolsOf(locale);
  const size = Math.abs(value);
  const text = size >= 1e15 || size < 1e-9 ? value.toExponential(5).replace(/\.?0+e/, "e") : String(Number(value.toPrecision(15)));
  if (text.includes("e")) {
    const [mantissa, exponent] = text.split("e");
    const power = Number(exponent);
    return `${mantissa.replace(".", decimal)}E${power < 0 ? "-" : "+"}${String(Math.abs(power)).padStart(2, "0")}`;
  }
  return text.replace(".", decimal);
}

function group(digits: string, separator: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

function renderNumber(value: number, tokens: Token[], locale: string) {
  const symbols = symbolsOf(locale);
  const digitIndexes = tokens.flatMap((token, index) => (token.kind === "digit" ? [index] : []));
  const exponentAt = tokens.findIndex((token) => token.kind === "exponent");
  const pointAt = tokens.findIndex((token, index) => token.kind === "point" && (exponentAt < 0 || index < exponentAt));
  const integerEnd = pointAt >= 0 ? pointAt : exponentAt >= 0 ? exponentAt : tokens.length;
  const integerSlots = digitIndexes.filter((index) => index < integerEnd);
  const fractionSlots = digitIndexes.filter((index) => index > pointAt && pointAt >= 0 && (exponentAt < 0 || index < exponentAt));
  const exponentSlots = exponentAt >= 0 ? digitIndexes.filter((index) => index > exponentAt) : [];
  let grouping = false;
  let scale = 0;
  tokens.forEach((token, index) => {
    if (token.kind !== "comma" || index > integerEnd) return;
    if (integerSlots.some((slot) => slot > index)) grouping = true;
    else if (integerSlots.length > 0) scale += 1;
  });
  const percents = tokens.filter((token) => token.kind === "percent").length;
  let number = Math.abs(value) * 100 ** percents / 1000 ** scale;
  const fractionDigits = fractionSlots.length;
  const fractionZeros = fractionSlots.filter((index) => (tokens[index] as { char: string }).char === "0").length;
  let exponentText = "";
  if (exponentAt >= 0) {
    let power = number === 0 ? 0 : Math.floor(Math.log10(number));
    let mantissa = number / 10 ** power;
    if (Number(mantissa.toFixed(fractionDigits)) >= 10) {
      power += 1;
      mantissa /= 10;
    }
    number = mantissa;
    const sign = (tokens[exponentAt] as { sign: string }).sign;
    exponentText = `E${power < 0 ? "-" : sign === "+" ? "+" : ""}${String(Math.abs(power)).padStart(Math.max(1, exponentSlots.length), "0")}`;
  }
  const fixed = number < 1e21 ? number.toFixed(fractionDigits) : String(number);
  const [integerDigits, fractionText = ""] = fixed.split(".");
  let fraction = fractionText;
  while (fraction.length > fractionZeros && fraction.endsWith("0")) fraction = fraction.slice(0, -1);
  const integerZeros = integerSlots.filter((index) => (tokens[index] as { char: string }).char === "0").length;
  let integer = integerDigits === "0" && integerZeros === 0 ? "" : integerDigits.padStart(integerZeros, "0");
  const firstSlot = integerSlots[0] ?? fractionSlots[0] ?? -1;
  const lastSlot = integerSlots.at(-1) ?? -1;
  const interleaved = tokens.some((token, index) => token.kind === "literal" && index > firstSlot && index < lastSlot);
  const fills = new Map<number, string>();
  if (interleaved) {
    let rest = integer;
    for (let slot = integerSlots.length - 1; slot >= 0; slot -= 1) {
      const char = (tokens[integerSlots[slot]] as { char: string }).char;
      if (slot === 0) fills.set(integerSlots[slot], rest || (char === "0" ? "0" : ""));
      else {
        fills.set(integerSlots[slot], rest ? rest.slice(-1) : char === "0" ? "0" : "");
        rest = rest.slice(0, -1);
      }
    }
  } else if (grouping) {
    integer = group(integer, symbols.group);
  }
  let out = "";
  tokens.forEach((token, index) => {
    if (token.kind === "literal") out += token.text;
    else if (token.kind === "percent") out += "%";
    else if (token.kind === "digit") {
      if (interleaved && fills.has(index)) out += fills.get(index);
      else if (index === integerSlots[0] && !interleaved) out += integer;
      else if (index === fractionSlots[0]) out += fraction;
    } else if (token.kind === "point" && index === pointAt) {
      if (integerSlots.length === 0) out += integer;
      out += symbols.decimal;
    } else if (token.kind === "exponent") out += exponentText;
  });
  return out;
}

function renderDate(value: number, tokens: Token[], locale: string, date1904: boolean) {
  const symbols = symbolsOf(locale);
  const moment = momentOf(value, date1904);
  const twelve = tokens.some((token) => token.kind === "ampm");
  const pad = (number: number, width = 2) => String(number).padStart(width, "0");
  const weekday = new Date(utcDay(moment.year, moment.month, moment.day)).getUTCDay();
  let out = "";
  tokens.forEach((token, index) => {
    if (token.kind === "literal") out += token.text;
    else if (token.kind === "date") {
      const size = token.text.length;
      const letter = token.text[0];
      if (letter === "y") out += size <= 2 ? pad(moment.year % 100) : pad(moment.year, 4);
      else if (letter === "m" && minuteAt(tokens, index)) out += size >= 2 ? pad(moment.minute) : String(moment.minute);
      else if (letter === "m") {
        if (size === 1) out += String(moment.month);
        else if (size === 2) out += pad(moment.month);
        else if (size === 3) out += symbols.shortMonths[moment.month - 1];
        else if (size === 4) out += symbols.months[moment.month - 1];
        else out += symbols.months[moment.month - 1].charAt(0).toUpperCase();
      } else if (letter === "d") {
        if (size === 1) out += String(moment.day);
        else if (size === 2) out += pad(moment.day);
        else if (size === 3) out += symbols.shortDays[weekday];
        else out += symbols.days[weekday];
      } else if (letter === "h") {
        const hour = twelve ? ((moment.hour + 11) % 12) + 1 : moment.hour;
        out += size >= 2 ? pad(hour) : String(hour);
      } else if (letter === "s") out += size >= 2 ? pad(moment.second) : String(moment.second);
    } else if (token.kind === "elapsed") {
      const units = token.unit === "h" ? Math.floor(value * 24) : token.unit === "m" ? Math.floor(value * 1440) : Math.round(value * 86400);
      out += pad(units, token.width);
    } else if (token.kind === "ampm") {
      const morning = moment.hour < 12;
      const [am, pm] = token.text.split("/");
      out += morning ? am : pm;
    } else if (token.kind === "fraction") {
      const fraction = value * 86400 - Math.floor(value * 86400);
      out += symbols.decimal + fraction.toFixed(token.width).slice(2);
    }
  });
  return out;
}

function localeDate(value: number, format: string, locale: string, date1904: boolean) {
  const moment = momentOf(value, date1904);
  const date = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(
    utcDay(moment.year, moment.month, moment.day),
  );
  return format === builtinFormats[22] ? `${date} ${String(moment.hour).padStart(2, "0")}:${String(moment.minute).padStart(2, "0")}` : date;
}

export function formatBookNumber(value: number, format: string, locale: string, date1904 = false) {
  if (localeDateFormats.has(format)) return localeDate(value, format, locale, date1904);
  const sections = formatSections(format);
  let section = sections[0];
  let signed = value < 0;
  if (sections.length >= 3 && value === 0) section = sections[2];
  else if (sections.length >= 2 && value < 0) {
    section = sections[1];
    signed = false;
  }
  if (section.empty) return "";
  if (section.general) return generalNumber(sections.length >= 2 && value < 0 ? Math.abs(value) : value, locale);
  const tokens = section.tokens;
  if (tokens.some((token) => token.kind === "date" || token.kind === "elapsed" || token.kind === "ampm")) {
    return renderDate(value, tokens, locale, date1904);
  }
  if (!tokens.some((token) => token.kind === "digit")) {
    const text = tokens.map((token) => (token.kind === "literal" ? token.text : token.kind === "at" ? generalNumber(value, locale) : "")).join("");
    return text.trim();
  }
  const text = renderNumber(value, tokens, locale).trim();
  return signed && /[1-9]/.test(text) ? `-${text}` : text;
}

function widthOf(value: string | number | NumberCell | null | undefined) {
  if (value === null || value === undefined) return 0;
  if (typeof value === "object") return Math.max(String(value.value).length, Math.min(value.format.length, 12));
  return String(value).length;
}

export function tableXlsx(
  name: string,
  headers: readonly string[],
  rows: readonly (readonly (string | number | NumberCell | null | undefined)[])[],
) {
  const sample = rows.slice(0, 200);
  const columns = headers.map((header, index): Column => {
    const width = sample.reduce((widest, row) => Math.max(widest, widthOf(row[index])), header.length);
    return { header, kind: "text", width: Math.min(48, Math.max(12, width + 2)) };
  });
  const bytes = writeXlsx([{ name, columns, rows: rows.map((row) => row.map((cell) => cell ?? undefined)) }]);
  return new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
