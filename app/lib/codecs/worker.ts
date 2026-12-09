import type { Size } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { VendorDownloadError } from "~/lib/vendor";
import { distinctColors, encoderQuality, flatten, keepsPalette, psnr } from "./pixels";
import { type CodecProblem, type CodecReply, type CodecRequest, encodings, type Settings } from "./types";

type Scope = {
  onmessage: ((event: MessageEvent<CodecRequest>) => void) | null;
  postMessage(message: CodecReply): void;
};

type Quantizer = {
  quantize(data: BufferSource, width: number, height: number, colors: number, dither: number): Uint8ClampedArray;
};

const scope = globalThis as unknown as Scope;
const sizes = new Map<number, (size: Size) => void>();
let quantizer: Promise<Quantizer> | undefined;

class Problem extends Error {
  constructor(readonly problem: CodecProblem) {
    super(problem);
  }
}

async function readPixels(file: Blob) {
  const bitmap = await decodeImage(file).catch((error: unknown) => {
    throw error instanceof VendorDownloadError ? error : new Problem("unreadable");
  });
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Problem("failed");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

function loadQuantizer() {
  quantizer ??= import("../../../node_modules/@squoosh-kit/imagequant/dist/wasm/imagequant/imagequant.js").then(
    ({ default: factory }) => (factory as (options: object) => Promise<Quantizer>)({ noInitialRun: true }),
  );
  return quantizer;
}

async function optimisePng(image: ImageData) {
  const { default: optimise } = await import("@jsquash/oxipng/optimise");
  return optimise(image, { level: 2 });
}

async function encodePng(image: ImageData, settings: Settings) {
  if (!settings.reduceColors || settings.quality >= 100 || distinctColors(image.data, 256) <= 256) return optimisePng(image);
  const { quantize } = await loadQuantizer();
  const reduced = new Uint8ClampedArray(quantize(image.data, image.width, image.height, 256, 1));
  if (!keepsPalette(psnr(image.data, reduced), settings.quality)) return optimisePng(image);
  return optimisePng(new ImageData(reduced, image.width, image.height));
}

async function encode(image: ImageData, settings: Settings): Promise<ArrayBuffer> {
  const quality = encoderQuality(settings.format, settings.quality);
  if (settings.format === "jpeg") {
    const { default: encodeJpeg } = await import("@jsquash/jpeg/encode");
    return encodeJpeg(image, { quality });
  }
  if (settings.format === "webp") {
    const { default: encodeWebp } = await import("@jsquash/webp/encode");
    return encodeWebp(image, { quality });
  }
  if (settings.format === "avif") {
    const { default: encodeAvif } = await import("@jsquash/avif/encode");
    return encodeAvif(image, { quality });
  }
  return encodePng(image, settings);
}

function askSize(id: number, source: Size) {
  return new Promise<Size>((resolve) => {
    sizes.set(id, resolve);
    scope.postMessage({ type: "source", id, size: source });
  });
}

async function run(id: number, file: Blob, settings: Settings) {
  let image = await readPixels(file);
  const source = { width: image.width, height: image.height };
  const size = settings.sized ? await askSize(id, source) : source;
  if (size.width !== source.width || size.height !== source.height) {
    const { default: resize } = await import("@jsquash/resize");
    image = await resize(image, { ...size, method: "lanczos3", fitMethod: "stretch", premultiply: true, linearRGB: true });
  }
  const flattened = settings.format === "jpeg" && flatten(image.data);
  const data = await encode(image, settings);
  const blob = new Blob([data], { type: encodings[settings.format].mime });
  scope.postMessage({ type: "done", id, result: { blob, width: image.width, height: image.height, source, flattened } });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type === "size") {
    sizes.get(request.id)?.(request.size);
    sizes.delete(request.id);
    return;
  }
  run(request.id, request.file, request.settings).catch((error: unknown) => {
    scope.postMessage({ type: "error", id: request.id, problem: error instanceof Problem ? error.problem : navigator.onLine ? "failed" : "offline" });
  });
};
