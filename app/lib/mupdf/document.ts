import * as mupdf from "mupdf";
import type { PdfFault } from "./types";

export class EngineFault extends Error {
  constructor(readonly fault: PdfFault) {
    super(fault);
    this.name = "EngineFault";
  }
}

export function faultOf(error: unknown): PdfFault {
  return error instanceof EngineFault ? error.fault : "failed";
}

function loadDocument(data: Uint8Array) {
  let document: mupdf.Document;
  try {
    document = mupdf.Document.openDocument(data, "application/pdf");
  } catch {
    throw new EngineFault("broken");
  }
  const pdf = document.asPDF();
  if (!pdf) {
    document.destroy();
    throw new EngineFault("broken");
  }
  return pdf;
}

export function pageCount(document: mupdf.PDFDocument) {
  let count = 0;
  try {
    count = document.countPages();
  } catch {
    count = 0;
  }
  if (count === 0) throw new EngineFault("broken");
  return count;
}

function authenticate(document: mupdf.PDFDocument, password: string) {
  const variants = new Set([password, password.normalize("NFC"), password.normalize("NFKC")]);
  return [...variants].some((variant) => document.authenticatePassword(variant) !== 0);
}

function isEncrypted(document: mupdf.PDFDocument) {
  const encryption = document.getMetaData(mupdf.Document.META_ENCRYPTION);
  return encryption !== undefined && encryption !== "None";
}

export async function withDocument<T>(
  data: Uint8Array,
  password: string | undefined,
  use: (document: mupdf.PDFDocument) => T | Promise<T>,
) {
  const document = loadDocument(data);
  try {
    if (document.needsPassword()) {
      if (password === undefined) throw new EngineFault("password");
      if (!authenticate(document, password)) throw new EngineFault("wrong-password");
    }
    pageCount(document);
    return await use(document);
  } finally {
    document.destroy();
  }
}

export function inspectPdf(data: Uint8Array) {
  const document = loadDocument(data);
  try {
    if (document.needsPassword()) return { lock: "password" as const, pages: null };
    return { lock: isEncrypted(document) ? ("restrictions" as const) : ("none" as const), pages: pageCount(document) };
  } finally {
    document.destroy();
  }
}

export function saveDocument(document: mupdf.PDFDocument, options: Record<string, string>) {
  const buffer = document.saveToBuffer(options);
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
  }
}

export function protectPdf(data: Uint8Array, password: string) {
  const secret = password.normalize("NFC");
  return withDocument(data, undefined, (document) =>
    saveDocument(document, { garbage: "yes", encrypt: "aes-256", "user-password": secret, "owner-password": secret }),
  );
}

export function unlockPdf(data: Uint8Array, password: string | undefined) {
  return withDocument(data, password, (document) => saveDocument(document, { garbage: "yes", encrypt: "none" }));
}
