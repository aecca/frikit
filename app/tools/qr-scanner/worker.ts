import {
  formatToLabel,
  matrixBarcodeFormats,
  prepareZXingModule,
  purgeZXingModule,
  type ReaderOptions,
  readBarcodes,
} from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { decodeImage, fitWithin } from "~/lib/image";
import { inReadingOrder, type Placed } from "./logic";
import type { ReaderReply, ReaderRequest } from "./reader";

type Scope = {
  onmessage: ((event: MessageEvent<ReaderRequest>) => void) | null;
  postMessage(message: ReaderReply): void;
};

const scope = globalThis as unknown as Scope;
const largest = 4096;
const previewSide = 1600;
const overrides = {
  locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path),
};
const matrix = new Set<string>(matrixBarcodeFormats);

prepareZXingModule({ overrides });

class Unreadable extends Error {}

function pixels(bitmap: ImageBitmap) {
  const { width, height } = fitWithin(bitmap.width, bitmap.height, largest, largest);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is not available");
  context.drawImage(bitmap, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function previewOf(bitmap: ImageBitmap) {
  const { width, height } = fitWithin(bitmap.width, bitmap.height, previewSide, previewSide);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
}

async function read(bitmap: ImageBitmap, options: ReaderOptions) {
  const image = pixels(bitmap);
  bitmap.close();
  const results = await readBarcodes(image, options).catch((error: unknown) => {
    purgeZXingModule();
    prepareZXingModule({ overrides });
    throw error;
  });
  return inReadingOrder(
    results.map(
      (result): Placed => ({
        format: formatToLabel(result.format) ?? result.format,
        linear: !matrix.has(result.format),
        text: result.text,
        x: Math.min(result.position.topLeft.x, result.position.bottomLeft.x),
        y: Math.min(result.position.topLeft.y, result.position.topRight.y),
      }),
    ),
  );
}

async function handle(request: ReaderRequest): Promise<ReaderReply> {
  try {
    if ("frame" in request) return { id: request.id, codes: await read(request.frame, { maxNumberOfSymbols: 1 }) };
    const bitmap = await decodeImage(request.file).catch(() => {
      throw new Unreadable();
    });
    const preview = request.preview ? await previewOf(bitmap).catch(() => undefined) : undefined;
    return { id: request.id, codes: await read(bitmap, { maxNumberOfSymbols: 255 }), preview };
  } catch (error) {
    return { id: request.id, problem: error instanceof Unreadable ? "unreadable" : "failed" };
  }
}

let queue = Promise.resolve();

scope.onmessage = (event) => {
  queue = queue.then(async () => scope.postMessage(await handle(event.data)));
};
