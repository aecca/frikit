import type { Size } from "~/lib/geometry";
import { decodeImage, scaleSteps } from "~/lib/image";
import { decontaminate, edgeColors, modelInput, modelSide, type Provider, refineMask, workingSize } from "./engine";

type Ort = typeof import("onnxruntime-web/wasm");
type Session = Awaited<ReturnType<Ort["InferenceSession"]["create"]>>;

export type Cutout = { blob: Blob; width: number; height: number; reduced: boolean };
export type Problem = "unreadable" | "failed";

export type Command =
  | { type: "load"; provider: Provider; glue: string; binary: Uint8Array; model: Uint8Array; threads: number }
  | { type: "cut"; id: string; file: Blob };

export type Reply =
  | { type: "ready"; provider: Provider }
  | { type: "broken" }
  | { type: "cut"; id: string; cutout: Cutout }
  | { type: "cut"; id: string; problem: Problem };

let ort: Ort | undefined;
let session: Session | undefined;
let provider: Provider = "wasm";
let model: Uint8Array | undefined;

function reply(message: Reply) {
  self.postMessage(message);
}

function createSession(target: Provider) {
  if (!ort || !model) throw new Error("The model is not loaded");
  return ort.InferenceSession.create(model, { executionProviders: [target], logSeverityLevel: 3 });
}

async function useCpu() {
  await session?.release().catch(() => undefined);
  session = undefined;
  provider = "wasm";
  session = await createSession(provider);
  model = undefined;
}

async function load(request: Extract<Command, { type: "load" }>) {
  ort = request.provider === "webgpu" ? await import("onnxruntime-web/webgpu") : await import("onnxruntime-web/wasm");
  ort.env.logLevel = "error";
  ort.env.wasm.numThreads = request.threads;
  ort.env.wasm.wasmBinary = request.binary;
  ort.env.wasm.wasmPaths = { mjs: request.glue };
  model = request.model;
  provider = request.provider;
  try {
    session = await createSession(provider);
    if (provider === "wasm") model = undefined;
  } catch (error) {
    if (provider !== "webgpu") throw error;
    await useCpu();
  }
}

async function run(input: Float32Array) {
  if (!ort || !session) throw new Error("The model is not loaded");
  const results = await session.run({ input: new ort.Tensor("float32", input, [1, 3, modelSide, modelSide]) }, ["output"]);
  const output = results.output;
  const mask = (await output.getData()) as Float32Array;
  output.dispose();
  return mask;
}

async function infer(input: Float32Array) {
  try {
    return await run(input);
  } catch (error) {
    if (provider !== "webgpu") throw error;
    await useCpu();
    return run(input);
  }
}

function context(canvas: OffscreenCanvas) {
  const result = canvas.getContext("2d");
  if (!result) throw new Error("Canvas is not available");
  return result;
}

function release(canvas: OffscreenCanvas) {
  canvas.width = 0;
  canvas.height = 0;
}

function resized(source: ImageBitmap | OffscreenCanvas, from: Size, to: Size) {
  let current: ImageBitmap | OffscreenCanvas = source;
  for (const step of scaleSteps(from, to)) {
    const next = new OffscreenCanvas(step.width, step.height);
    const target = context(next);
    target.imageSmoothingQuality = "high";
    target.drawImage(current, 0, 0, step.width, step.height);
    if (current !== source && current instanceof OffscreenCanvas) release(current);
    current = next;
  }
  return current as OffscreenCanvas;
}

function maskCanvas(alpha: Uint8ClampedArray) {
  const canvas = new OffscreenCanvas(modelSide, modelSide);
  const image = new ImageData(modelSide, modelSide);
  for (let index = 0; index < alpha.length; index += 1) image.data[index * 4 + 3] = alpha[index];
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

async function cutOut(bitmap: ImageBitmap): Promise<Cutout> {
  const source = { width: bitmap.width, height: bitmap.height };
  const size = workingSize(source.width, source.height);
  const full = resized(bitmap, source, size);
  bitmap.close();
  try {
    const small = resized(full, size, { width: modelSide, height: modelSide });
    const pixels = context(small).getImageData(0, 0, modelSide, modelSide).data;
    release(small);
    const alpha = refineMask(await infer(modelInput(pixels)), modelSide, modelSide);
    const colors = edgeColors(pixels, alpha, modelSide, modelSide);
    const mask = maskCanvas(alpha);
    const target = context(full);
    target.globalCompositeOperation = "destination-in";
    target.imageSmoothingQuality = "high";
    target.drawImage(mask, 0, 0, size.width, size.height);
    release(mask);
    const image = target.getImageData(0, 0, size.width, size.height);
    decontaminate(image.data, size.width, size.height, colors, { width: modelSide, height: modelSide });
    target.putImageData(image, 0, 0);
    const blob = await full.convertToBlob({ type: "image/png" });
    return { blob, ...size, reduced: size.width !== source.width || size.height !== source.height };
  } finally {
    release(full);
  }
}

async function cut(id: string, file: Blob) {
  const bitmap = await decodeImage(file).catch(() => undefined);
  if (!bitmap) {
    reply({ type: "cut", id, problem: "unreadable" });
    return;
  }
  try {
    reply({ type: "cut", id, cutout: await cutOut(bitmap) });
  } catch {
    reply({ type: "cut", id, problem: "failed" });
  } finally {
    bitmap.close();
  }
}

let queue = Promise.resolve();

self.addEventListener("message", (event: MessageEvent<Command>) => {
  const command = event.data;
  queue = queue.then(async () => {
    if (command.type === "cut") {
      await cut(command.id, command.file);
      return;
    }
    try {
      await load(command);
      reply({ type: "ready", provider });
    } catch {
      reply({ type: "broken" });
    }
  });
});
