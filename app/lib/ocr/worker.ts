import { initDet, initRec, setOCREnv } from "esearch-ocr";
import type { Size } from "~/lib/geometry";
import { decodeImage, scaleSteps } from "~/lib/image";
import { composeSpans, normalizeLines, type OcrBox, readDictionary, workingSize } from "./engine";

type Ort = typeof import("onnxruntime-web/wasm");
type Detector = Awaited<ReturnType<typeof initDet>>;
type Recognizer = Awaited<ReturnType<typeof initRec>>;

export type Problem = "unreadable" | "failed";

export type Command =
  | {
      type: "load";
      glue: string;
      binary: Uint8Array;
      detector: Uint8Array;
      recognizer: Uint8Array;
      dictionary: Uint8Array;
      threads: number;
    }
  | { type: "read"; id: string; file: Blob; turns: number };

export type Reply =
  | { type: "ready" }
  | { type: "broken" }
  | { type: "progress"; id: string; done: number; total: number }
  | { type: "read"; id: string; text: string; boxes: OcrBox[] }
  | { type: "read"; id: string; problem: Problem };

let detector: Detector | undefined;
let recognizer: Recognizer | undefined;
let current: string | undefined;

function reply(message: Reply) {
  self.postMessage(message);
}

async function load(command: Extract<Command, { type: "load" }>) {
  const ort: Ort = await import("onnxruntime-web/wasm");
  ort.env.logLevel = "error";
  ort.env.wasm.numThreads = command.threads;
  ort.env.wasm.wasmBinary = command.binary;
  ort.env.wasm.wasmPaths = { mjs: command.glue };
  setOCREnv({});
  const ortOption = { executionProviders: ["wasm"], logSeverityLevel: 3 as const };
  detector = await initDet({ ort, ortOption, input: command.detector });
  recognizer = await initRec({
    ort,
    ortOption,
    input: command.recognizer,
    decodeDic: readDictionary(new TextDecoder().decode(command.dictionary)).join("\n"),
    optimize: { space: false },
    on: (index, _result, total) => {
      if (current) reply({ type: "progress", id: current, done: index + 1, total });
    },
  });
}

function context(canvas: OffscreenCanvas) {
  const result = canvas.getContext("2d", { willReadFrequently: true });
  if (!result) throw new Error("Canvas is not available");
  return result;
}

function release(canvas: OffscreenCanvas) {
  canvas.width = 0;
  canvas.height = 0;
}

function picture(bitmap: ImageBitmap, size: Size, turns: number) {
  let source: ImageBitmap | OffscreenCanvas = bitmap;
  for (const step of scaleSteps({ width: bitmap.width, height: bitmap.height }, size).slice(0, -1)) {
    const next = new OffscreenCanvas(step.width, step.height);
    const target = context(next);
    target.imageSmoothingQuality = "high";
    target.drawImage(source, 0, 0, step.width, step.height);
    if (source instanceof OffscreenCanvas) release(source);
    source = next;
  }
  const sideways = turns % 2 === 1;
  const canvas = new OffscreenCanvas(sideways ? size.height : size.width, sideways ? size.width : size.height);
  const target = context(canvas);
  target.fillStyle = "#ffffff";
  target.fillRect(0, 0, canvas.width, canvas.height);
  target.imageSmoothingQuality = "high";
  target.translate(canvas.width / 2, canvas.height / 2);
  target.rotate((turns * Math.PI) / 2);
  target.drawImage(source, -size.width / 2, -size.height / 2, size.width, size.height);
  if (source instanceof OffscreenCanvas) release(source);
  const image = target.getImageData(0, 0, canvas.width, canvas.height);
  release(canvas);
  return image;
}

async function read(command: Extract<Command, { type: "read" }>) {
  if (!detector || !recognizer) throw new Error("The model is not loaded");
  const bitmap = await decodeImage(command.file).catch(() => undefined);
  if (!bitmap) {
    reply({ type: "read", id: command.id, problem: "unreadable" });
    return;
  }
  const image = picture(bitmap, workingSize(bitmap.width, bitmap.height), command.turns);
  bitmap.close();
  const detected = await detector.det(image);
  current = command.id;
  const lines = await recognizer.rec(detected);
  current = undefined;
  const composed = composeSpans(lines);
  reply({
    type: "read",
    id: command.id,
    text: composed.text,
    boxes: normalizeLines(lines, image.width, image.height, composed.spans),
  });
}

let queue = Promise.resolve();

self.addEventListener("message", (event: MessageEvent<Command>) => {
  const command = event.data;
  queue = queue.then(async () => {
    if (command.type === "read") {
      try {
        await read(command);
      } catch {
        current = undefined;
        reply({ type: "read", id: command.id, problem: "failed" });
      }
      return;
    }
    try {
      await load(command);
      reply({ type: "ready" });
    } catch {
      reply({ type: "broken" });
    }
  });
});
