import type { PDFDocumentProxy } from "pdfjs-dist";

const assets = import.meta.env.DEV ? "/node_modules/pdfjs-dist/" : "/pdfjs/";

let library: ReturnType<typeof loadLibrary> | undefined;

async function loadLibrary() {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

export async function openPdf(data: Uint8Array) {
  library ??= loadLibrary();
  const { getDocument } = await library;
  return getDocument({
    data: data.slice(),
    wasmUrl: `${assets}wasm/`,
    standardFontDataUrl: `${assets}standard_fonts/`,
    cMapUrl: `${assets}cmaps/`,
    iccUrl: `${assets}iccs/`,
  }).promise;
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
