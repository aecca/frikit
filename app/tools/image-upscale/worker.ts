import { scaleSteps } from "~/lib/image";
import { blendTile, type Plan, padded, type Provider, type Scale, type Tile, tileInput, tiles } from "./logic";

type Ort = typeof import("onnxruntime-web/wasm");
type Session = Awaited<ReturnType<Ort["InferenceSession"]["create"]>>;

export type Upscaled = { blob: Blob; width: number; height: number };

export type Command =
  | { type: "load"; provider: Provider; glue: string; binary: Uint8Array; models: Record<Scale, Uint8Array>; threads: number }
  | { type: "upscale"; id: string; bitmap: ImageBitmap; plan: Plan; mime: string }
  | { type: "cancel"; id: string };

export type Reply =
  | { type: "ready"; provider: Provider }
  | { type: "broken" }
  | { type: "progress"; id: string; done: number; total: number }
  | { type: "done"; id: string; upscaled: Upscaled }
  | { type: "failed"; id: string }
  | { type: "cancelled"; id: string };

let ort: Ort | undefined;
let provider: Provider = "wasm";
let models: Record<Scale, Uint8Array> | undefined;
const sessions = new Map<Scale, Session>();
const cancelled = new Set<string>();

function reply(message: Reply) {
  self.postMessage(message);
}

async function session(scale: Scale) {
  const existing = sessions.get(scale);
  if (existing) return existing;
  if (!ort || !models) throw new Error("The model is not loaded");
  const created = await ort.InferenceSession.create(models[scale], { executionProviders: [provider], logSeverityLevel: 3 });
  sessions.set(scale, created);
  return created;
}

async function useCpu() {
  await Promise.all([...sessions.values()].map((existing) => existing.release().catch(() => undefined)));
  sessions.clear();
  provider = "wasm";
}

async function load(request: Extract<Command, { type: "load" }>) {
  ort = request.provider === "webgpu" ? await import("onnxruntime-web/webgpu") : await import("onnxruntime-web/wasm");
  ort.env.logLevel = "error";
  ort.env.wasm.numThreads = request.threads;
  ort.env.wasm.wasmBinary = request.binary;
  ort.env.wasm.wasmPaths = { mjs: request.glue };
  models = request.models;
  provider = request.provider;
  try {
    await session(2);
  } catch (error) {
    if (provider !== "webgpu") throw error;
    await useCpu();
    await session(2);
  }
}

async function run(scale: Scale, input: Float32Array, tile: Tile) {
  if (!ort) throw new Error("The model is not loaded");
  const current = await session(scale);
  const results = await current.run({ pixel_values: new ort.Tensor("float32", input, [1, 3, tile.height, tile.width]) });
  const output = results.reconstruction;
  const data = (await output.getData()) as Float32Array;
  output.dispose();
  return data;
}

async function prepare(scale: Scale) {
  try {
    await session(scale);
  } catch (error) {
    if (provider !== "webgpu") throw error;
    await useCpu();
    await session(scale);
  }
}

async function infer(scale: Scale, input: Float32Array, tile: Tile) {
  try {
    return await run(scale, input, tile);
  } catch (error) {
    if (provider !== "webgpu") throw error;
    await useCpu();
    return run(scale, input, tile);
  }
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

function resized(source: ImageBitmap, width: number, height: number) {
  let current: ImageBitmap | OffscreenCanvas = source;
  for (const step of scaleSteps({ width: source.width, height: source.height }, { width, height })) {
    const next = new OffscreenCanvas(step.width, step.height);
    const target = context(next);
    target.imageSmoothingQuality = "high";
    target.drawImage(current, 0, 0, step.width, step.height);
    if (current instanceof OffscreenCanvas) release(current);
    current = next;
  }
  return current as OffscreenCanvas;
}

function transparent(pixels: Uint8ClampedArray) {
  for (let index = 3; index < pixels.length; index += 4) if (pixels[index] < 255) return true;
  return false;
}

async function upscale(request: Extract<Command, { type: "upscale" }>): Promise<Upscaled | null> {
  const { bitmap, plan, mime } = request;
  const source = resized(bitmap, plan.input.width, plan.input.height);
  const original = context(source).getImageData(0, 0, plan.input.width, plan.input.height).data;
  const image = padded(original, plan.input.width, plan.input.height);
  const output = new Uint8ClampedArray(plan.output.width * plan.output.height * 4);
  const list = tiles(image.width, image.height);
  await prepare(plan.scale);
  reply({ type: "progress", id: request.id, done: 0, total: list.length });
  for (const [index, tile] of list.entries()) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (cancelled.has(request.id)) {
      release(source);
      return null;
    }
    const result = await infer(plan.scale, tileInput(image.pixels, image.width, tile), tile);
    blendTile(output, plan.output, result, tile, plan.scale);
    reply({ type: "progress", id: request.id, done: index + 1, total: list.length });
  }
  const canvas = new OffscreenCanvas(plan.output.width, plan.output.height);
  const target = context(canvas);
  if (mime === "image/png" && transparent(original)) {
    const alpha = new OffscreenCanvas(plan.output.width, plan.output.height);
    const smooth = context(alpha);
    smooth.imageSmoothingQuality = "high";
    smooth.drawImage(source, 0, 0, plan.output.width, plan.output.height);
    const mask = smooth.getImageData(0, 0, plan.output.width, plan.output.height).data;
    release(alpha);
    for (let index = 3; index < output.length; index += 4) output[index] = mask[index];
  }
  release(source);
  target.putImageData(new ImageData(output, plan.output.width, plan.output.height), 0, 0);
  try {
    const blob = await canvas.convertToBlob(mime === "image/png" ? { type: "image/png" } : { type: "image/jpeg", quality: 0.92 });
    return { blob, ...plan.output };
  } finally {
    release(canvas);
  }
}

async function handle(request: Extract<Command, { type: "upscale" }>) {
  try {
    const upscaled = await upscale(request);
    reply(upscaled ? { type: "done", id: request.id, upscaled } : { type: "cancelled", id: request.id });
  } catch {
    reply({ type: "failed", id: request.id });
  } finally {
    request.bitmap.close();
    cancelled.delete(request.id);
  }
}

let queue = Promise.resolve();

self.addEventListener("message", (event: MessageEvent<Command>) => {
  const command = event.data;
  if (command.type === "cancel") {
    cancelled.add(command.id);
    return;
  }
  queue = queue.then(async () => {
    if (command.type === "upscale") {
      await handle(command);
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
