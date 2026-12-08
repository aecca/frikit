import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { countZipXmls, diagnoseFiles, inspectPdfBytes, inspectXmlText } from "./diagnose";

function jpegWithGpsAndCamera() {
  // Minimal valid JPEG with APP1 Exif (little-endian TIFF) containing Make="Apple" and GPSInfo IFD with valid lat/lon
  const chunks: number[] = [];
  const pushU16 = (v: number) => chunks.push(v & 0xff, (v >> 8) & 0xff);
  const pushU32 = (v: number) => chunks.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i += 1) chunks.push(s.charCodeAt(i));
    chunks.push(0);
  };
  // TIFF header (8 bytes): II, 42, offset=8
  chunks.push(0x49, 0x49);
  pushU16(42);
  pushU32(8);
  // IFD0 at offset 8: 2 entries (2 + 24 + 4 = 30 bytes -> ends at 38)
  pushU16(2);
  // Entry 1: Make (0x010f), ASCII(2), count=6, offset=38
  pushU16(0x010f);
  pushU16(2);
  pushU32(6);
  pushU32(38);
  // Entry 2: GPSInfo IFD pointer (0x8825), LONG(4), count=1, value=44
  pushU16(0x8825);
  pushU16(4);
  pushU32(1);
  pushU32(44);
  // next IFD = 0
  pushU32(0);
  // offset 38: "Apple\0" (6 bytes -> ends at 44)
  pushStr("Apple");
  // offset 44: GPS IFD: 4 entries (2 + 48 + 4 = 54 bytes -> ends at 98)
  pushU16(4);
  // GPSLatitudeRef (0x0001): "S\0"
  pushU16(0x0001);
  pushU16(2);
  pushU32(2);
  chunks.push("S".charCodeAt(0), 0, 0, 0);
  // GPSLatitude (0x0002): 3 RATIONALs at offset 98 (24 bytes -> ends at 122)
  pushU16(0x0002);
  pushU16(5);
  pushU32(3);
  pushU32(98);
  // GPSLongitudeRef (0x0003): "W\0"
  pushU16(0x0003);
  pushU16(2);
  pushU32(2);
  chunks.push("W".charCodeAt(0), 0, 0, 0);
  // GPSLongitude (0x0004): 3 RATIONALs at offset 122 (24 bytes -> ends at 146)
  pushU16(0x0004);
  pushU16(5);
  pushU32(3);
  pushU32(122);
  // next IFD = 0
  pushU32(0);
  // Latitude 12° 2' 47" S
  pushU32(12);
  pushU32(1);
  pushU32(2);
  pushU32(1);
  pushU32(47);
  pushU32(1);
  // Longitude 77° 2' 34" W
  pushU32(77);
  pushU32(1);
  pushU32(2);
  pushU32(1);
  pushU32(34);
  pushU32(1);

  const app1Payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...chunks];
  const len = app1Payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 0xff, len & 0xff, ...app1Payload, 0xff, 0xd9]);
}

describe("diagnose", () => {
  it("detects encrypted PDFs and counts pages", () => {
    const plain = strToU8("%PDF-1.7\n1 0 obj << /Type /Pages >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Type /Page >> endobj\n");
    expect(inspectPdfBytes(plain)).toEqual({ encrypted: false, pages: 2 });

    const locked = strToU8("%PDF-1.7\n1 0 obj << /Type /Page >> endobj\ntrailer << /Encrypt 5 0 R >>\n");
    expect(inspectPdfBytes(locked)).toEqual({ encrypted: true, pages: 1 });
  });

  it("identifies SUNAT, CFDI, and DIAN XML invoices", () => {
    expect(inspectXmlText('<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0"/>')).toBe("CFDI");
    expect(inspectXmlText('<Invoice><cbc:CustomizationID schemeAgencyName="PE:SUNAT">2.0</cbc:CustomizationID></Invoice>')).toBe("SUNAT");
    expect(inspectXmlText("<AttachedDocument><cbc:ProfileID>DIAN 2.1</cbc:ProfileID></AttachedDocument>")).toBe("DIAN");
    expect(inspectXmlText("<note><body>hola</body></note>")).toBeUndefined();
  });

  it("identifies NF-e, SII and SRI XML documents and leaves their other files alone", () => {
    expect(inspectXmlText('<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe versao="4.00">')).toBe("NF-e");
    expect(inspectXmlText('<procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe"><evento><infEvento>')).toBeUndefined();
    expect(inspectXmlText('<EnvioDTE xmlns="http://www.sii.cl/SiiDte" version="1.0"><SetDTE ID="SetDoc">')).toBe("SII");
    expect(inspectXmlText('<DTE xmlns="http://www.sii.cl/SiiDte" version="1.0"><Documento ID="F1T33">')).toBe("SII");
    expect(inspectXmlText('<RespuestaDTE xmlns="http://www.sii.cl/SiiDte" version="1.0"><Resultado ID="R">')).toBeUndefined();
    expect(inspectXmlText('<factura id="comprobante" version="1.1.0"><infoTributaria><ambiente>2</ambiente>')).toBe("SRI");
    expect(inspectXmlText("<autorizacion><estado>AUTORIZADO</estado><comprobante>&lt;notaCredito id=&quot;comprobante&quot;&gt;&lt;infoTributaria&gt;")).toBe("SRI");
    expect(inspectXmlText('<comprobanteRetencion id="comprobante"><infoTributaria>')).toBeUndefined();
  });

  it("counts XML files inside a ZIP archive ignoring macOS metadata entries", () => {
    const zip = zipSync({
      "factura-1.xml": strToU8("<xml/>"),
      "carpeta/factura-2.XML": strToU8("<xml/>"),
      "__MACOSX/._factura-1.xml": strToU8("junk"),
      "resumen.pdf": strToU8("pdf"),
    });
    expect(countZipXmls(zip)).toBe(2);
  });

  it("diagnoses GPS metadata in a JPEG photo", async () => {
    const file = new File([jpegWithGpsAndCamera()], "vacaciones.jpg", { type: "image/jpeg" });
    const result = await diagnoseFiles([file]);
    expect(result.facts.location).toBe(true);
    expect(result.facts.camera).toBe("Apple");
    expect(result.finding).toEqual({ id: "image-metadata", reason: "gps", camera: "Apple" });
  });

  it("suggests unlocking encrypted PDFs and merging multiple PDFs", async () => {
    const locked = new File([strToU8("%PDF-1.7\ntrailer << /Encrypt 4 0 R >>")], "contrato.pdf", { type: "application/pdf" });
    expect((await diagnoseFiles([locked])).finding).toEqual({ id: "pdf-unlock", reason: "encryptedPdf" });

    const a = new File([strToU8("%PDF-1.7")], "a.pdf", { type: "application/pdf" });
    const b = new File([strToU8("%PDF-1.7")], "b.pdf", { type: "application/pdf" });
    expect((await diagnoseFiles([a, b])).finding).toEqual({ id: "pdf-merge", reason: "manyPdfs", count: 2 });
  });

  it("suggests invoice-xml for XML invoices and ZIP batches", async () => {
    const xml = new File(
      [strToU8('<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0"/>')],
      "F001.xml",
      { type: "application/xml" },
    );
    expect(await diagnoseFiles([xml])).toEqual({
      facts: { invoice: "CFDI" },
      finding: { id: "invoice-xml", reason: "invoice", standard: "CFDI", count: 1 },
    });

    const zip = new File(
      [zipSync({ "a.xml": strToU8("<a/>"), "b.xml": strToU8("<b/>"), "c.xml": strToU8("<c/>") })],
      "facturas.zip",
      { type: "application/zip" },
    );
    expect(await diagnoseFiles([zip])).toEqual({
      facts: { xmlCount: 3 },
      finding: { id: "invoice-xml", reason: "invoice", standard: undefined, count: 3 },
    });

    const month = new File(
      [
        zipSync({
          "R-20100000001-01-F001-1.xml": strToU8("<ar:ApplicationResponse/>"),
          "20100000001-01-F001-1.xml": strToU8('<Invoice><cbc:ID schemeAgencyName="PE:SUNAT">F001-1</cbc:ID></Invoice>'),
          "leeme.txt": strToU8("hola"),
        }),
      ],
      "noviembre.zip",
      { type: "application/zip" },
    );
    expect(await diagnoseFiles([month])).toEqual({
      facts: { invoice: "SUNAT", xmlCount: 2 },
      finding: { id: "invoice-xml", reason: "invoice", standard: "SUNAT", count: 2 },
    });
  });

  it("diagnoses HEIC images, large videos, and multi-audio batches", async () => {
    const heic = new File([new Uint8Array(100)], "IMG_0412.HEIC", { type: "image/heic" });
    expect((await diagnoseFiles([heic])).finding).toEqual({ id: "heic-to-jpg", reason: "heic", gps: false, count: 1 });

    const a1 = new File([new Uint8Array(10)], "p1.mp3", { type: "audio/mpeg" });
    const a2 = new File([new Uint8Array(10)], "p2.mp3", { type: "audio/mpeg" });
    expect((await diagnoseFiles([a1, a2])).finding).toEqual({ id: "audio-merge", reason: "manyAudios", count: 2 });
  });

  it("diagnoses spreadsheets, Markdown/LaTeX files, and non-invoice ZIP archives", async () => {
    const csv = new File([strToU8("a,b\n1,2")], "ventas.csv", { type: "text/csv" });
    expect(await diagnoseFiles([csv])).toEqual({
      facts: { format: "csv" },
      finding: { id: "table-viewer", reason: "spreadsheet", format: "csv" },
    });

    const xlsx = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "reporte.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(await diagnoseFiles([xlsx])).toEqual({
      facts: { format: "xlsx" },
      finding: { id: "table-viewer", reason: "spreadsheet", format: "xlsx" },
    });

    const md = new File([strToU8("# Notas\n$$E=mc^2$$")], "apuntes.md", { type: "text/markdown" });
    expect(await diagnoseFiles([md])).toEqual({
      facts: { format: "markdown" },
      finding: { id: "markdown-latex", reason: "markdown" },
    });

    const zip = new File(
      [zipSync({ "foto.png": strToU8("png"), "notas/leeme.txt": strToU8("hola"), "__MACOSX/._foto.png": strToU8("junk") })],
      "paquete.zip",
      { type: "application/zip" },
    );
    expect(await diagnoseFiles([zip])).toEqual({
      facts: { zipFiles: 2 },
      finding: { id: "zip-files", reason: "zipArchive", count: 2 },
    });

    const svg = new File([strToU8('<svg viewBox="0 0 10 10"></svg>')], "logo.svg", { type: "image/svg+xml" });
    expect(await diagnoseFiles([svg])).toEqual({
      facts: { format: "svg" },
      finding: { id: "svg-converter", reason: "svg" },
    });

    const sql = new File([strToU8("SELECT * FROM users;")], "consulta.sql", { type: "text/plain" });
    expect(await diagnoseFiles([sql])).toEqual({
      facts: { format: "sql" },
      finding: { id: "sql-formatter", reason: "sql" },
    });

    const json = new File([strToU8('{"a":1}')], "config.json", { type: "application/json" });
    expect(await diagnoseFiles([json])).toEqual({
      facts: { format: "json" },
      finding: { id: "json-formatter", reason: "json" },
    });

    const yaml = new File([strToU8("app: frikit\n")], "docker.yml", { type: "text/yaml" });
    expect(await diagnoseFiles([yaml])).toEqual({
      facts: { format: "yaml" },
      finding: { id: "data-converter", reason: "config", format: "yaml" },
    });

    const toml = new File([strToU8('name = "frikit"\n')], "Cargo.toml", { type: "text/plain" });
    expect(await diagnoseFiles([toml])).toEqual({
      facts: { format: "toml" },
      finding: { id: "data-converter", reason: "config", format: "toml" },
    });

    const docx = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "contrato.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    expect(await diagnoseFiles([docx])).toEqual({
      facts: { format: "docx" },
      finding: { id: "pdf-word", reason: "docx" },
    });

    const sqlite = new File([strToU8("SQLite format 3\0")], "ventas.sqlite", { type: "application/x-sqlite3" });
    expect(await diagnoseFiles([sqlite])).toEqual({
      facts: { format: "sqlite" },
      finding: { id: "sql-playground", reason: "sqlite" },
    });

    const geojson = new File([strToU8('{"type":"FeatureCollection","features":[]}')], "ruta.geojson", { type: "application/geo+json" });
    expect(await diagnoseFiles([geojson])).toEqual({
      facts: { format: "map" },
      finding: { id: "map-viewer", reason: "map" },
    });

    const gpx = new File([strToU8("<gpx/>")], "sendero.gpx", { type: "application/gpx+xml" });
    expect(await diagnoseFiles([gpx])).toEqual({
      facts: { format: "map" },
      finding: { id: "map-viewer", reason: "map" },
    });

    const srt = new File([strToU8("1\n00:00:01,000 --> 00:00:03,000\nHola\n")], "video.srt", { type: "text/plain" });
    expect(await diagnoseFiles([srt])).toEqual({
      facts: { format: "subtitle" },
      finding: { id: "subtitle-editor", reason: "subtitle" },
    });
  });
});
