import { unzipSync } from "fflate";
import { isKind } from "./file-kinds";
import { extensionOf } from "./files";
import { inspectImage } from "./metadata";

export type InvoiceStandard = "SUNAT" | "CFDI" | "DIAN" | "NF-e" | "SII" | "SRI";

export type FileFacts = {
  location?: boolean;
  camera?: string;
  heic?: boolean;
  encrypted?: boolean;
  pages?: number;
  invoice?: InvoiceStandard;
  xmlCount?: number;
  zipFiles?: number;
  format?: "xlsx" | "csv" | "markdown" | "svg" | "sql" | "json" | "yaml" | "toml" | "docx" | "sqlite" | "map" | "subtitle";
};

export type Finding =
  | { id: "image-metadata"; reason: "gps"; camera?: string }
  | { id: "heic-to-jpg"; reason: "heic"; gps: boolean; count: number }
  | { id: "svg-converter"; reason: "svg" }
  | { id: "image-compress"; reason: "largeImage"; count: number }
  | { id: "images-to-pdf"; reason: "manyImages"; count: number }
  | { id: "pdf-unlock"; reason: "encryptedPdf" }
  | { id: "pdf-merge"; reason: "manyPdfs"; count: number }
  | { id: "pdf-compress"; reason: "largePdf"; pages?: number }
  | { id: "pdf-word"; reason: "docx" }
  | { id: "invoice-xml"; reason: "invoice"; standard?: InvoiceStandard; count: number }
  | { id: "zip-files"; reason: "zipArchive"; count: number }
  | { id: "table-viewer"; reason: "spreadsheet"; format: "xlsx" | "csv" }
  | { id: "markdown-latex"; reason: "markdown" }
  | { id: "sql-formatter"; reason: "sql" }
  | { id: "sql-playground"; reason: "sqlite" }
  | { id: "map-viewer"; reason: "map" }
  | { id: "subtitle-editor"; reason: "subtitle" }
  | { id: "json-formatter"; reason: "json" }
  | { id: "data-converter"; reason: "config"; format: "yaml" | "toml" }
  | { id: "video-merge"; reason: "manyVideos"; count: number }
  | { id: "video-compress"; reason: "largeVideo" }
  | { id: "audio-merge"; reason: "manyAudios"; count: number }
  | { id: "audio-transcribe"; reason: "audio" };

export type Diagnosis = {
  facts: FileFacts;
  finding: Finding | null;
};

const megabyte = 1024 * 1024;
const maxInspectBytes = 32 * megabyte;
const latin1 = new TextDecoder("latin1");
const utf8 = new TextDecoder("utf-8");

function isHeicName(name: string) {
  const ext = extensionOf(name);
  return ext === "heic" || ext === "heif";
}

export function inspectPdfBytes(bytes: Uint8Array): { encrypted: boolean; pages?: number } {
  const head = latin1.decode(bytes.subarray(0, 1024));
  if (!head.includes("%PDF-")) return { encrypted: false };
  const body = latin1.decode(bytes);
  const encrypted = /\/Encrypt(?:\s|\d|<<|\[)/.test(body);
  const matches = body.match(/\/Type\s*\/Page\b(?!s)/g);
  return { encrypted, pages: matches && matches.length > 0 ? matches.length : undefined };
}

export function inspectXmlText(text: string): InvoiceStandard | undefined {
  if (/sat\.gob\.mx\/cfd|<cfdi:Comprobante\b/i.test(text)) return "CFDI";
  if (/DianExtensions|dian\.gov\.co|AttachedDocument|<cbc:ProfileID>\s*DIAN\b/i.test(text)) return "DIAN";
  if (/PE:SUNAT|urn:sunat:|sunat\.gob\.pe/i.test(text)) return "SUNAT";
  if (/portalfiscal\.inf\.br\/nfe/i.test(text) && /<(?:\w+:)?infNFe\b/.test(text)) return "NF-e";
  if (/sii\.cl\/SiiDte/i.test(text) && /<(?:\w+:)?(?:DTE|SetDTE)\b/.test(text)) return "SII";
  if (/(?:<|&lt;)(?:factura|notaCredito|notaDebito)\b/.test(text) && /(?:<|&lt;)infoTributaria(?:>|&gt;)/.test(text)) return "SRI";
  if (/urn:oasis:names:specification:ubl:schema:xsd:(?:Invoice|CreditNote|DebitNote)-2/i.test(text) && /schemeID="6"/.test(text)) {
    return "SUNAT";
  }
  return undefined;
}

const sniffedEntries = 5;
const sniffedBytes = 24 * 1024;

export function inspectZipStats(bytes: Uint8Array): { files: number; xmls: number; standard?: InvoiceStandard } {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return { files: 0, xmls: 0 };
  let files = 0;
  let xmls = 0;
  let sniffed = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter(entry) {
        if (entry.name.endsWith("/") || entry.name.startsWith("__MACOSX/")) return false;
        const base = entry.name.split("/").pop() ?? "";
        if (!base || base.startsWith("._")) return false;
        files += 1;
        if (!/\.xml$/i.test(base)) return false;
        xmls += 1;
        if (sniffed >= sniffedEntries || entry.originalSize > maxInspectBytes) return false;
        sniffed += 1;
        return true;
      },
    });
  } catch {
    return { files: 0, xmls: 0 };
  }
  for (const data of Object.values(entries)) {
    const standard = inspectXmlText(utf8.decode(data.subarray(0, sniffedBytes)));
    if (standard) return { files, xmls, standard };
  }
  return { files, xmls };
}

export function countZipXmls(bytes: Uint8Array): number {
  return inspectZipStats(bytes).xmls;
}

async function readHead(file: File, limit: number) {
  return new Uint8Array(await file.slice(0, Math.min(file.size, limit)).arrayBuffer());
}

export async function diagnoseFiles(files: File[]): Promise<Diagnosis> {
  if (files.length === 0) return { facts: {}, finding: null };
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  if (files.every((file) => isKind(file, "pdf"))) {
    if (files.length > 1) {
      return { facts: {}, finding: { id: "pdf-merge", reason: "manyPdfs", count: files.length } };
    }
    const [file] = files;
    const pdf = file.size <= maxInspectBytes ? inspectPdfBytes(await readHead(file, maxInspectBytes)) : { encrypted: false };
    const facts: FileFacts = { ...(pdf.encrypted ? { encrypted: true } : {}), ...(pdf.pages ? { pages: pdf.pages } : {}) };
    if (pdf.encrypted) return { facts, finding: { id: "pdf-unlock", reason: "encryptedPdf" } };
    if (file.size > 1.5 * megabyte) return { facts, finding: { id: "pdf-compress", reason: "largePdf", pages: pdf.pages } };
    return { facts, finding: null };
  }

  if (files.every((file) => isKind(file, "image"))) {
    const heicCount = files.filter((file) => isHeicName(file.name)).length;
    if (files.length > 1) {
      if (heicCount > 0) return { facts: { heic: true }, finding: { id: "heic-to-jpg", reason: "heic", gps: false, count: heicCount } };
      if (totalSize > 2 * megabyte) return { facts: {}, finding: { id: "image-compress", reason: "largeImage", count: files.length } };
      return { facts: {}, finding: { id: "images-to-pdf", reason: "manyImages", count: files.length } };
    }
    const [file] = files;
    if (extensionOf(file.name) === "svg" || file.type === "image/svg+xml") {
      return { facts: { format: "svg" }, finding: { id: "svg-converter", reason: "svg" } };
    }
    const report = file.size <= maxInspectBytes ? inspectImage(await readHead(file, maxInspectBytes)) : null;
    const heic = isHeicName(file.name) || (report?.status === "ready" && report.kind === "heif");
    const location = report?.status === "ready" && Boolean(report.location);
    const camera = report?.status === "ready" ? report.camera : undefined;
    const facts: FileFacts = { ...(location ? { location: true } : {}), ...(camera ? { camera } : {}), ...(heic ? { heic: true } : {}) };
    if (heic) return { facts, finding: { id: "heic-to-jpg", reason: "heic", gps: location, count: 1 } };
    if (location) return { facts, finding: { id: "image-metadata", reason: "gps", camera } };
    if (file.size > megabyte) return { facts, finding: { id: "image-compress", reason: "largeImage", count: 1 } };
    return { facts, finding: null };
  }

  if (files.every((file) => isKind(file, "xml"))) {
    let xmlCount = 0;
    let zipFiles = 0;
    let standard: InvoiceStandard | undefined;
    for (const file of files) {
      if (extensionOf(file.name) === "zip") {
        if (file.size <= maxInspectBytes) {
          const stats = inspectZipStats(await readHead(file, maxInspectBytes));
          xmlCount += stats.xmls;
          zipFiles += stats.files;
          standard ??= stats.standard;
        }
      } else {
        xmlCount += 1;
        if (!standard) standard = inspectXmlText(utf8.decode(await readHead(file, sniffedBytes)));
      }
    }
    const facts: FileFacts = { ...(standard ? { invoice: standard } : {}), ...(xmlCount > 1 ? { xmlCount } : {}) };
    if (standard || xmlCount > 0) {
      return { facts, finding: { id: "invoice-xml", reason: "invoice", standard, count: Math.max(1, xmlCount) } };
    }
    if (files.every((file) => extensionOf(file.name) === "zip")) {
      return {
        facts: zipFiles > 0 ? { zipFiles } : {},
        finding: { id: "zip-files", reason: "zipArchive", count: zipFiles },
      };
    }
    return { facts, finding: null };
  }

  if (files.every((file) => isKind(file, "video"))) {
    if (files.length > 1) return { facts: {}, finding: { id: "video-merge", reason: "manyVideos", count: files.length } };
    return { facts: {}, finding: files[0].size > 16 * megabyte ? { id: "video-compress", reason: "largeVideo" } : null };
  }

  if (files.every((file) => isKind(file, "audio"))) {
    if (files.length > 1) return { facts: {}, finding: { id: "audio-merge", reason: "manyAudios", count: files.length } };
    return { facts: {}, finding: { id: "audio-transcribe", reason: "audio" } };
  }

  if (files.length === 1) {
    const ext = extensionOf(files[0].name);
    if (ext === "xlsx") {
      return { facts: { format: "xlsx" }, finding: { id: "table-viewer", reason: "spreadsheet", format: "xlsx" } };
    }
    if (ext === "csv" || ext === "tsv") {
      return { facts: { format: "csv" }, finding: { id: "table-viewer", reason: "spreadsheet", format: "csv" } };
    }
    if (ext === "md" || ext === "markdown" || ext === "tex") {
      return { facts: { format: "markdown" }, finding: { id: "markdown-latex", reason: "markdown" } };
    }
    if (ext === "svg") {
      return { facts: { format: "svg" }, finding: { id: "svg-converter", reason: "svg" } };
    }
    if (ext === "sql") {
      return { facts: { format: "sql" }, finding: { id: "sql-formatter", reason: "sql" } };
    }
    if (ext === "sqlite" || ext === "db" || ext === "sqlite3") {
      return { facts: { format: "sqlite" }, finding: { id: "sql-playground", reason: "sqlite" } };
    }
    if (ext === "geojson" || ext === "gpx" || ext === "kml") {
      return { facts: { format: "map" }, finding: { id: "map-viewer", reason: "map" } };
    }
    if (ext === "srt" || ext === "vtt") {
      return { facts: { format: "subtitle" }, finding: { id: "subtitle-editor", reason: "subtitle" } };
    }
    if (ext === "json") {
      return { facts: { format: "json" }, finding: { id: "json-formatter", reason: "json" } };
    }
    if (ext === "yaml" || ext === "yml") {
      return { facts: { format: "yaml" }, finding: { id: "data-converter", reason: "config", format: "yaml" } };
    }
    if (ext === "toml") {
      return { facts: { format: "toml" }, finding: { id: "data-converter", reason: "config", format: "toml" } };
    }
    if (ext === "docx") {
      return { facts: { format: "docx" }, finding: { id: "pdf-word", reason: "docx" } };
    }
  }

  return { facts: {}, finding: null };
}
