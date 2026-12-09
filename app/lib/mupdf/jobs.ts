import * as mupdf from "mupdf";
import { compressPdf, loadCodecs } from "./compress";
import { faultOf, inspectPdf, protectPdf, unlockPdf } from "./document";
import { docxToPdf } from "./docx-pdf";
import { readLayout } from "./layout";
import { readLines } from "./lines";
import { redactPdf } from "./redact";
import { extractText } from "./text";
import type { EngineReply, EngineRequest } from "./types";
import { readWordSource, renderPageImage } from "./word";

mupdf.setLog(() => {});

async function runJob(request: EngineRequest, onProgress: (value: number) => void) {
  if (request.type === "codecs") return loadCodecs();
  const data = new Uint8Array(await request.file.arrayBuffer());
  switch (request.type) {
    case "inspect":
      return inspectPdf(data);
    case "compress":
      return compressPdf(data, request.level, onProgress);
    case "protect":
      return protectPdf(data, request.password);
    case "unlock":
      return unlockPdf(data, request.password);
    case "text":
      return extractText(data);
    case "word":
      return readWordSource(data, onProgress);
    case "render":
      return renderPageImage(data, request.page, request.longest);
    case "docx":
      return docxToPdf(data);
    case "layout":
      return readLayout(data, onProgress);
    case "lines":
      return readLines(data, request.page);
    case "redact":
      return redactPdf(data, request.boxes);
  }
}

function transfers(result: Awaited<ReturnType<typeof runJob>>): Transferable[] {
  if (result instanceof Uint8Array) return [result.buffer];
  if (result && "data" in result) return [result.data.buffer];
  if (result && "title" in result) return [...new Set(result.pages.flatMap((page) => page.pictures.map((picture) => picture.data.buffer)))];
  return [];
}

export async function handleJob(request: EngineRequest, reply: (message: EngineReply, transfer?: Transferable[]) => void) {
  try {
    const result = await runJob(request, (value) => reply({ type: "progress", id: request.id, value }));
    reply({ type: "done", id: request.id, result }, transfers(result));
  } catch (error) {
    reply({ type: "error", id: request.id, fault: faultOf(error) });
  }
}
