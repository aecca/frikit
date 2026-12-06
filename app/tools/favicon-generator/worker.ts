import resize from "@jsquash/resize";
import optimise from "@jsquash/oxipng/optimise";
import { decodeImage } from "~/lib/image";
import { fitLongest, placement } from "./logic";
import type { MakerReply, MakerRequest } from "./maker";

type Scope = {
  onmessage: ((event: MessageEvent<MakerRequest>) => void) | null;
  postMessage(message: MakerReply, transfer?: Transferable[]): void;
};

const scope = globalThis as unknown as Scope;
const working = 1024;
let base: ImageData | undefined;

class Unreadable extends Error {}

function scaled(image: ImageData, width: number, height: number) {
  if (image.width === width && image.height === height) return Promise.resolve(image);
  return resize(image, { width, height, method: "lanczos3", fitMethod: "stretch", premultiply: true, linearRGB: true });
}

async function readSource(source: Blob | ImageData) {
  if (source instanceof ImageData) return source;
  const bitmap = await decodeImage(source).catch(() => {
    throw new Unreadable();
  });
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function load(source: Blob | ImageData) {
  const image = await readSource(source);
  const size = { width: image.width, height: image.height };
  const fitted = Math.max(size.width, size.height) > working ? fitLongest(size, working) : size;
  base = await scaled(image, fitted.width, fitted.height);
  return size;
}

async function render(size: number, padding: number, background: string | null) {
  if (!base) throw new Error("Nothing loaded");
  const place = placement(base, size, padding);
  const image = await scaled(base, place.width, place.height);
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
    const bitmap = await createImageBitmap(image);
    context.drawImage(bitmap, place.x, place.y);
    bitmap.close();
  } else {
    context.putImageData(image, place.x, place.y);
  }
  return optimise(context.getImageData(0, 0, size, size), { level: 2, optimiseAlpha: true });
}

async function handle(request: MakerRequest) {
  try {
    if (request.type === "load") {
      scope.postMessage({ id: request.id, type: "loaded", size: await load(request.source) });
      return;
    }
    const png = await render(request.size, request.padding, request.background);
    scope.postMessage({ id: request.id, type: "rendered", png }, [png]);
  } catch (error) {
    scope.postMessage({ id: request.id, type: "error", problem: error instanceof Unreadable ? "unreadable" : "failed" });
  }
}

let queue = Promise.resolve();

scope.onmessage = (event) => {
  queue = queue.then(() => handle(event.data));
};
