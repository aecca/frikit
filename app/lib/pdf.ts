import type { PDFDocumentProxy } from "pdfjs-dist";
import { VendorDownloadError } from "./vendor";

const assets = import.meta.env.DEV ? "/node_modules/pdfjs-dist/" : "/pdfjs/";
const imageDecoders = ["openjpeg.wasm", "jbig2.wasm", "qcms_bg.wasm"];

let library: ReturnType<typeof loadLibrary> | undefined;

async function loadLibrary() {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

function pdfLibrary() {
  library ??= loadLibrary().catch((error: unknown) => {
    library = undefined;
    throw new VendorDownloadError("pdfjs-dist", error);
  });
  return library;
}

async function fetchAsset(url: string) {
  const response = await fetch(url).catch((error: unknown) => {
    throw new VendorDownloadError(url, error);
  });
  if (!response.ok) throw new VendorDownloadError(url);
  await response.arrayBuffer();
}

export async function preparePdf() {
  const { GlobalWorkerOptions } = await pdfLibrary();
  await Promise.all([GlobalWorkerOptions.workerSrc, ...imageDecoders.map((name) => `${assets}wasm/${name}`)].map(fetchAsset));
}

async function rebuilt(data: Uint8Array) {
  const { PDFDocument } = await import("pdf-lib");
  try {
    return await (await PDFDocument.load(data, { updateMetadata: false })).save({ useObjectStreams: false });
  } catch {
    return undefined;
  }
}

export async function openPdf(data: Uint8Array) {
  const { getDocument } = await pdfLibrary();
  const open = (bytes: Uint8Array) =>
    getDocument({
      data: bytes.slice(),
      wasmUrl: `${assets}wasm/`,
      standardFontDataUrl: `${assets}standard_fonts/`,
      cMapUrl: `${assets}cmaps/`,
      iccUrl: `${assets}iccs/`,
    }).promise;
  try {
    return await open(data);
  } catch (error) {
    const repaired = error instanceof Error && error.name === "InvalidPDFException" ? await rebuilt(data) : undefined;
    if (!repaired) throw error;
    return open(repaired);
  }
}

export async function renderPage(document: PDFDocumentProxy, pageNumber: number, size: { width: number } | { scale: number }) {
  const page = await document.getPage(pageNumber);
  const scale = "scale" in size ? size.scale : size.width / page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return canvas;
}

export function isPasswordError(error: unknown) {
  return error instanceof Error && (error.name === "PasswordException" || /encrypt/i.test(error.message));
}
