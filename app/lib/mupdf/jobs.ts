import * as mupdf from "mupdf";
import { compressPdf } from "./compress";
import { faultOf, inspectPdf, protectPdf, unlockPdf } from "./document";
import { extractText } from "./text";
import type { EngineReply, EngineRequest } from "./types";

mupdf.setLog(() => {});

async function runJob(request: EngineRequest, onProgress: (value: number) => void) {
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
  }
}

export async function handleJob(request: EngineRequest, reply: (message: EngineReply, transfer?: Transferable[]) => void) {
  try {
    const result = await runJob(request, (value) => reply({ type: "progress", id: request.id, value }));
    reply({ type: "done", id: request.id, result }, result instanceof Uint8Array ? [result.buffer] : []);
  } catch (error) {
    reply({ type: "error", id: request.id, fault: faultOf(error) });
  }
}
