import { strToU8, zipSync, zlibSync } from "fflate";

export type SheetPart = { name: string; body: string; hidden?: boolean; drawing?: string; media?: readonly Uint8Array[] };

export type BookPart = { sheets: readonly SheetPart[]; styles?: string; names?: string };

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relations = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelations = "http://schemas.openxmlformats.org/package/2006/relationships";
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const emu = 12_700;

const priceWidth = 14;

function columnPoints(width: number) {
  return Math.trunc(((256 * width + 18) / 256) * 7) * 0.75;
}

export const plainStyles =
  `<styleSheet xmlns="${main}"><fonts count="1"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts>` +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export function escapeText(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function cellXml(reference: string, value: string | number | boolean | null, style = 0, formula?: string) {
  const styled = style ? ` s="${style}"` : "";
  const formulaXml = formula === undefined ? "" : `<f>${escapeText(formula)}</f>`;
  if (value === null) return formulaXml ? `<c r="${reference}"${styled}>${formulaXml}</c>` : `<c r="${reference}"${styled}/>`;
  if (typeof value === "number") return `<c r="${reference}"${styled}>${formulaXml}<v>${value}</v></c>`;
  if (typeof value === "boolean") return `<c r="${reference}"${styled} t="b">${formulaXml}<v>${value ? 1 : 0}</v></c>`;
  if (formulaXml) return `<c r="${reference}"${styled} t="str">${formulaXml}<v>${escapeText(value)}</v></c>`;
  return `<c r="${reference}"${styled} t="inlineStr"><is><t xml:space="preserve">${escapeText(value)}</t></is></c>`;
}

function relationshipsXml(items: readonly string[]) {
  return strToU8(`${header}<Relationships xmlns="${packageRelations}">${items.join("")}</Relationships>`);
}

function mediaName(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8 ? "jpeg" : "png";
}

export function packXlsx({ sheets, styles = plainStyles, names = "" }: BookPart) {
  const files: Record<string, Uint8Array> = {};
  const overrides: string[] = [
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
  ];
  const links: string[] = [];
  const entries: string[] = [];
  sheets.forEach((sheet, index) => {
    const number = index + 1;
    files[`xl/worksheets/sheet${number}.xml`] = strToU8(`${header}<worksheet xmlns="${main}" xmlns:r="${relations}">${sheet.body}</worksheet>`);
    overrides.push(`<Override PartName="/xl/worksheets/sheet${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    links.push(`<Relationship Id="rId${number}" Type="${relations}/worksheet" Target="worksheets/sheet${number}.xml"/>`);
    entries.push(`<sheet name="${escapeText(sheet.name)}" sheetId="${number}"${sheet.hidden ? ' state="hidden"' : ""} r:id="rId${number}"/>`);
    if (sheet.drawing === undefined) return;
    files[`xl/worksheets/_rels/sheet${number}.xml.rels`] = relationshipsXml([`<Relationship Id="rId1" Type="${relations}/drawing" Target="../drawings/drawing${number}.xml"/>`]);
    files[`xl/drawings/drawing${number}.xml`] = strToU8(
      `${header}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${relations}">${sheet.drawing}</xdr:wsDr>`,
    );
    overrides.push(`<Override PartName="/xl/drawings/drawing${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    const media = sheet.media ?? [];
    files[`xl/drawings/_rels/drawing${number}.xml.rels`] = relationshipsXml(
      media.map((bytes, item) => `<Relationship Id="rId${item + 1}" Type="${relations}/image" Target="../media/image${number}-${item + 1}.${mediaName(bytes)}"/>`),
    );
    media.forEach((bytes, item) => {
      files[`xl/media/image${number}-${item + 1}.${mediaName(bytes)}`] = bytes;
    });
  });
  links.push(`<Relationship Id="rId${sheets.length + 1}" Type="${relations}/styles" Target="styles.xml"/>`);
  files["[Content_Types].xml"] = strToU8(
    `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Default Extension="jpeg" ContentType="image/jpeg"/>' +
      `${overrides.join("")}</Types>`,
  );
  files["_rels/.rels"] = relationshipsXml([`<Relationship Id="rId1" Type="${relations}/officeDocument" Target="xl/workbook.xml"/>`]);
  files["xl/workbook.xml"] = strToU8(
    `${header}<workbook xmlns="${main}" xmlns:r="${relations}"><bookViews><workbookView/></bookViews><sheets>${entries.join("")}</sheets>${names ? `<definedNames>${names}</definedNames>` : ""}</workbook>`,
  );
  files["xl/_rels/workbook.xml.rels"] = relationshipsXml(links);
  files["xl/styles.xml"] = strToU8(styles.startsWith("<?xml") ? styles : header + styles);
  return zipSync(files, { level: 9 });
}

const crcTable = Array.from({ length: 256 }, (_, seed) => {
  let value = seed;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(strToU8(type), 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

export function encodePng(width: number, height: number, pixels: Uint8Array) {
  const stride = width * 4;
  const rows = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) rows.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const head = new Uint8Array(13);
  const view = new DataView(head.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  head[8] = 8;
  head[9] = 6;
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), pngChunk("IHDR", head), pngChunk("IDAT", zlibSync(rows, { level: 9 })), pngChunk("IEND", new Uint8Array())];
  const png = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

type Point = readonly [number, number];

const mountains: readonly Point[] = [
  [84, 318],
  [188, 176],
  [234, 236],
  [292, 144],
  [428, 318],
];

const snow: readonly Point[] = [
  [292, 144],
  [329, 191],
  [312, 203],
  [298, 186],
  [282, 204],
  [262, 191],
];

const brown = [0x3b, 0x24, 0x18] as const;
const copper = [0xc8, 0x74, 0x3a] as const;
const cream = [0xf6, 0xe7, 0xd4] as const;

function insidePolygon(x: number, y: number, points: readonly Point[]) {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[previous];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

function segmentDistance(x: number, y: number, [x1, y1]: Point, [x2, y2]: Point) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const along = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - along * dx, y - y1 - along * dy);
}

function logoColor(x: number, y: number) {
  const corner = 116;
  const nearX = x < corner ? corner : x > 512 - corner ? 512 - corner : x;
  const nearY = y < corner ? corner : y > 512 - corner ? 512 - corner : y;
  if (x < 0 || y < 0 || x > 512 || y > 512 || Math.hypot(x - nearX, y - nearY) > corner) return null;
  const cup = (x >= 136 && x <= 364 && y >= 300 && y <= 318) || (y >= 318 && Math.hypot(x - 250, y - 318) <= 114);
  const ring = x >= 384 && Math.abs(Math.hypot(x - 384, y - 366) - 40) <= 13;
  const handle = ring || segmentDistance(x, y, [364, 326], [384, 326]) <= 13 || segmentDistance(x, y, [384, 406], [320, 406]) <= 13;
  if (cup || handle || insidePolygon(x, y, snow)) return cream;
  return insidePolygon(x, y, mountains) ? copper : brown;
}

export function logoPng(size = 96) {
  const pixels = new Uint8Array(size * size * 4);
  const steps = 4;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let row = 0; row < steps; row += 1) {
        for (let column = 0; column < steps; column += 1) {
          const color = logoColor(((x + (column + 0.5) / steps) * 512) / size, ((y + (row + 0.5) / steps) * 512) / size);
          if (!color) continue;
          covered += 1;
          for (let channel = 0; channel < 3; channel += 1) sum[channel] += color[channel];
        }
      }
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) pixels[offset + channel] = covered ? Math.round(sum[channel] / covered) : 0;
      pixels[offset + 3] = Math.round((covered * 255) / (steps * steps));
    }
  }
  return encodePng(size, size, pixels);
}

const sampleStyles =
  `<styleSheet xmlns="${main}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;S/ &quot;#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/></numFmts>' +
  '<fonts count="8">' +
  '<font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="16"/><color rgb="FFF6E7D4"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><i/><sz val="10"/><color rgb="FF6B625B"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FF3B2418"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="13"/><color rgb="FF3B2418"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="14"/><color rgb="FF3B2418"/><name val="Calibri"/><family val="2"/></font>' +
  "</fonts>" +
  '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF3B2418"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFC8743A"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF6E7D4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="4"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD9D1C7"/></bottom><diagonal/></border>' +
  '<border><left/><right/><top style="thin"><color rgb="FF3B2418"/></top><bottom style="double"><color rgb="FF3B2418"/></bottom><diagonal/></border>' +
  '<border><left style="thin"><color rgb="FFFFFFFF"/></left><right style="thin"><color rgb="FFFFFFFF"/></right><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="21">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right"/></xf>' +
  '<xf numFmtId="164" fontId="5" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="6" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
  '<xf numFmtId="164" fontId="6" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="3" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="3" xfId="0" applyFill="1" applyBorder="1"/>' +
  '<xf numFmtId="14" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

const budget: readonly (readonly [string, readonly (readonly [string, number, string, number, string])[]])[] = [
  [
    "1. Obras civiles",
    [
      ["Demolición de tabiques y desmonte", 1, "glb", 2800, "Contratista de obra"],
      ["Piso porcelanato 60 × 60 cm instalado", 64, "m²", 98.5, "Contratista de obra"],
      ["Pintura látex en muros y techo", 180, "m²", 14.2, "Pintor"],
      ["Baño accesible con sanitarios", 1, "glb", 6400, "Contratista de obra"],
    ],
  ],
  [
    "2. Instalaciones",
    [
      ["Puntos eléctricos con cableado nuevo", 24, "pto", 85, "Electricista"],
      ["Iluminación LED sobre la barra", 6, "und", 260, "Electricista"],
      ["Agua y desagüe para la cafetera", 2, "pto", 340, "Gasfitero"],
    ],
  ],
  [
    "3. Mobiliario y equipos",
    [
      ["Barra de atención en madera y cuarzo", 1, "und", 9800, "Carpintería"],
      ["Mesa para dos personas", 10, "und", 420, "Carpintería"],
      ["Silla de madera tapizada", 24, "und", 185, "Carpintería"],
      ["Molino de café profesional", 1, "und", 5200, "Proveedor de equipos"],
    ],
  ],
];

const schedule: readonly (readonly [string, number, number])[] = [
  ["Demolición y retiro de desmonte", 1, 1],
  ["Instalaciones eléctricas y sanitarias", 2, 2],
  ["Piso y enchapes", 3, 2],
  ["Baño accesible", 4, 2],
  ["Pintura de muros y techo", 6, 1],
  ["Barra de atención", 6, 2],
  ["Mesas, sillas y equipos", 8, 1],
  ["Limpieza y prueba de equipos", 9, 1],
  ["Apertura del local", 10, 1],
];

function rowXml(number: number, cells: readonly string[], height?: number) {
  return `<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ""}>${cells.join("")}</row>`;
}

function budgetSheet() {
  const rows: string[] = [];
  const merges = ["A1:F1", "A2:F2"];
  const filler = (row: number, style: number, from = "B") =>
    ["A", "B", "C", "D", "E", "F"].filter((column) => column >= from).map((column) => cellXml(`${column}${row}`, null, style));
  rows.push(rowXml(1, [cellXml("A1", "Café Altura · Remodelación del local de Barranco", 1), ...filler(1, 1)], 42));
  rows.push(rowXml(2, [cellXml("A2", "Presupuesto referencial en soles · enero de 2027", 2)], 20));
  rows.push(
    rowXml(
      4,
      [
        cellXml("A4", "N.°", 3),
        cellXml("B4", "Descripción", 3),
        cellXml("C4", "Cantidad", 4),
        cellXml("D4", "Unidad", 20),
        cellXml("E4", "Precio unitario", 4),
        cellXml("F4", "Subtotal", 4),
        cellXml("G4", "A cargo de", 3),
      ],
      22,
    ),
  );
  let row = 5;
  const items: number[] = [];
  budget.forEach(([section, lines], group) => {
    rows.push(rowXml(row, [cellXml(`A${row}`, section, 5), ...filler(row, 5)], 20));
    merges.push(`A${row}:F${row}`);
    row += 1;
    lines.forEach(([description, quantity, unit, price, owner], line) => {
      items.push(row);
      const total = Math.round(quantity * price * 100) / 100;
      rows.push(
        rowXml(
          row,
          [
            cellXml(`A${row}`, `${group + 1}.${line + 1}`, 6),
            cellXml(`B${row}`, description, 7),
            cellXml(`C${row}`, quantity, 8),
            cellXml(`D${row}`, unit, 9),
            cellXml(`E${row}`, price, 10),
            cellXml(`F${row}`, total, 10, `C${row}*E${row}`),
            cellXml(`G${row}`, owner, 7),
          ],
          18,
        ),
      );
      row += 1;
    });
  });
  const subtotal = Math.round(budget.flatMap(([, lines]) => lines).reduce((sum, [, quantity, , price]) => sum + quantity * price, 0) * 100) / 100;
  const tax = Math.round(subtotal * 18) / 100;
  const first = items[0];
  const last = items[items.length - 1];
  row += 1;
  const subtotalRow = row;
  rows.push(rowXml(row, [cellXml(`E${row}`, "Subtotal", 11), cellXml(`F${row}`, subtotal, 12, `SUM(F${first}:F${last})`)]));
  row += 1;
  rows.push(rowXml(row, [cellXml(`E${row}`, "IGV (18 %)", 11), cellXml(`F${row}`, tax, 12, `ROUND(F${subtotalRow}*18%,2)`)]));
  row += 1;
  rows.push(rowXml(row, [cellXml(`E${row}`, "Total", 13), cellXml(`F${row}`, Math.round((subtotal + tax) * 100) / 100, 14, `F${subtotalRow}+F${subtotalRow + 1}`)], 24));
  row += 2;
  rows.push(
    rowXml(
      row,
      [
        cellXml(
          `A${row}`,
          "Precios referenciales. Incluyen materiales y mano de obra, salvo en mobiliario y equipos, que se entregan instalados. La oferta vale por 30 días.",
          15,
        ),
      ],
      30,
    ),
  );
  merges.push(`A${row}:F${row}`);
  const body =
    '<sheetPr><pageSetUpPr fitToPage="0"/></sheetPr>' +
    `<dimension ref="A1:G${row}"/>` +
    '<sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"/></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    '<cols><col min="1" max="1" width="6.5" customWidth="1"/><col min="2" max="2" width="40" customWidth="1"/><col min="3" max="3" width="10" customWidth="1"/>' +
    `<col min="4" max="4" width="8" customWidth="1"/><col min="5" max="6" width="${priceWidth}" customWidth="1"/><col min="7" max="7" width="22" hidden="1" customWidth="1"/></cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` +
    '<printOptions horizontalCentered="1"/>' +
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
    '<pageSetup paperSize="9" orientation="portrait"/>' +
    '<drawing r:id="rId1"/>';
  const side = 32;
  const drawing =
    '<xdr:oneCellAnchor editAs="oneCell">' +
    `<xdr:from><xdr:col>5</xdr:col><xdr:colOff>${Math.round((columnPoints(priceWidth) - side - 6) * emu)}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${5 * emu}</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="${side * emu}" cy="${side * emu}"/>` +
    '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
    '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
    `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${side * emu}" cy="${side * emu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>` +
    "<xdr:clientData/></xdr:oneCellAnchor>";
  return { body, drawing, last: row };
}

function scheduleSheet() {
  const weeks = 10;
  const columns = Array.from({ length: weeks }, (_, index) => String.fromCharCode(68 + index));
  const start = Date.UTC(2027, 0, 4);
  const serial = (time: number) => Math.round((time - Date.UTC(1899, 11, 30)) / 86_400_000);
  const rows: string[] = [rowXml(1, [cellXml("A1", "Cronograma de obra · 10 semanas", 19)], 26)];
  rows.push(
    rowXml(
      2,
      [cellXml("A2", "Actividad", 16), cellXml("B2", "Inicio", 16), cellXml("C2", "Semanas", 16), ...columns.map((column, index) => cellXml(`${column}2`, `S${index + 1}`, 16))],
      20,
    ),
  );
  schedule.forEach(([task, from, length], index) => {
    const row = index + 3;
    rows.push(
      rowXml(
        row,
        [
          cellXml(`A${row}`, task, 7),
          cellXml(`B${row}`, serial(start + (from - 1) * 7 * 86_400_000), 18),
          cellXml(`C${row}`, length, 6),
          ...columns.flatMap((column, week) => (week + 1 >= from && week + 1 < from + length ? [cellXml(`${column}${row}`, null, 17)] : [])),
        ],
        18,
      ),
    );
  });
  const last = schedule.length + 2;
  const body =
    `<dimension ref="A1:${columns[columns.length - 1]}${last}"/>` +
    '<sheetViews><sheetView workbookViewId="0"/></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="12" customWidth="1"/><col min="3" max="3" width="9" customWidth="1"/><col min="4" max="${3 + weeks}" width="5.5" customWidth="1"/></cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    '<printOptions horizontalCentered="1" gridLines="1"/>' +
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
    '<pageSetup paperSize="9" orientation="landscape"/>';
  return body;
}

export function budgetXlsx() {
  const sheet = budgetSheet();
  return packXlsx({
    styles: sampleStyles,
    names: `<definedName name="_xlnm.Print_Area" localSheetId="0">Presupuesto!$A$1:$F$${sheet.last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">Presupuesto!$4:$4</definedName>`,
    sheets: [
      { name: "Presupuesto", body: sheet.body, drawing: sheet.drawing, media: [logoPng()] },
      { name: "Cronograma", body: scheduleSheet() },
    ],
  });
}
