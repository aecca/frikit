import { afterPaint } from "~/lib/paint";
import { fetchVendorFiles, vendorUrl } from "~/lib/vendor";

export type FaceBox = { x: number; y: number; width: number; height: number; score: number };
export type DetectStage = { state: "downloading"; loaded: number; total: number } | { state: "preparing" } | { state: "detecting" };

export const YUNET_INPUT_SIZE = 640;
export const YUNET_STRIDES = [8, 16, 32] as const;

const runtime = "onnxruntime-web@1.31.1";
const runtimeFiles = {
  glue: `${runtime}/ort-wasm-simd-threaded.mjs`,
  binary: `${runtime}/ort-wasm-simd-threaded.wasm`,
};
const yunetModel = "face-detection-yunet@3cc26e7/face_detection_yunet_2023mar.onnx";

type Ort = typeof import("onnxruntime-web/wasm");
type Session = Awaited<ReturnType<Ort["InferenceSession"]["create"]>>;

let sessionPromise: Promise<{ ort: Ort; session: Session }> | null = null;

function clamp01(value: number) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function rgbaToYuNetInput(rgba: Uint8ClampedArray, size = YUNET_INPUT_SIZE): Float32Array {
  const area = size * size;
  const out = new Float32Array(3 * area);
  for (let i = 0; i < area; i += 1) {
    const off = i * 4;
    out[i] = rgba[off + 2];
    out[area + i] = rgba[off + 1];
    out[area * 2 + i] = rgba[off];
  }
  return out;
}

function iou(a: FaceBox, b: FaceBox) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

export function nmsFaces(candidates: FaceBox[], iouThreshold = 0.3, maxFaces = 50): FaceBox[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const kept: FaceBox[] = [];
  for (const box of sorted) {
    if (kept.every((other) => iou(box, other) <= iouThreshold)) {
      kept.push(box);
      if (kept.length >= maxFaces) break;
    }
  }
  return kept;
}

export function decodeYuNetOutputs(
  outputs: Record<string, { data: ArrayLike<number> }>,
  {
    scale,
    origWidth,
    origHeight,
    inputSize = YUNET_INPUT_SIZE,
    scoreThreshold = 0.6,
    iouThreshold = 0.3,
  }: {
    scale: number;
    origWidth: number;
    origHeight: number;
    inputSize?: number;
    scoreThreshold?: number;
    iouThreshold?: number;
  },
): FaceBox[] {
  const invScale = scale > 0 ? 1 / scale : 1;
  const raw: FaceBox[] = [];

  for (const stride of YUNET_STRIDES) {
    const cls = outputs[`cls_${stride}`]?.data;
    const obj = outputs[`obj_${stride}`]?.data;
    const bbox = outputs[`bbox_${stride}`]?.data;
    if (!cls || !obj || !bbox) continue;

    const grid = inputSize / stride;
    for (let r = 0; r < grid; r += 1) {
      for (let c = 0; c < grid; c += 1) {
        const idx = r * grid + c;
        const score = Math.sqrt(clamp01(Number(cls[idx])) * clamp01(Number(obj[idx])));
        if (score < scoreThreshold) continue;

        const b = idx * 4;
        const cx = (c + Number(bbox[b])) * stride;
        const cy = (r + Number(bbox[b + 1])) * stride;
        const w = Math.exp(Number(bbox[b + 2])) * stride;
        const h = Math.exp(Number(bbox[b + 3])) * stride;

        const x1 = Math.max(0, (cx - w / 2) * invScale);
        const y1 = Math.max(0, (cy - h / 2) * invScale);
        const x2 = Math.min(origWidth, (cx + w / 2) * invScale);
        const y2 = Math.min(origHeight, (cy + h / 2) * invScale);
        const width = x2 - x1;
        const height = y2 - y1;
        if (width >= 6 && height >= 6) {
          raw.push({ x: x1, y: y1, width, height, score });
        }
      }
    }
  }

  return nmsFaces(raw, iouThreshold);
}

async function loadYuNet(onStage: (stage: DetectStage) => void) {
  sessionPromise ??= (async () => {
    const [binary, model] = await fetchVendorFiles([runtimeFiles.binary, yunetModel], {
      onProgress: (loaded, total) => onStage({ state: "downloading", loaded, total }),
    });
    onStage({ state: "preparing" });
    const ort: Ort = await import("onnxruntime-web/wasm");
    ort.env.logLevel = "error";
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = binary;
    ort.env.wasm.wasmPaths = { mjs: new URL(vendorUrl(runtimeFiles.glue), location.href).href };
    const session = await ort.InferenceSession.create(model, {
      executionProviders: ["wasm"],
      logSeverityLevel: 3,
    });
    return { ort, session };
  })();
  sessionPromise.catch(() => {
    sessionPromise = null;
  });
  return sessionPromise;
}

type NativeFaceDetectorCtor = new (options?: { fastMode?: boolean }) => {
  detect(image: ImageBitmapSource): Promise<{ boundingBox: { x: number; y: number; width: number; height: number } }[]>;
};

export async function detectFacesInImage(image: ImageBitmap, onStage: (stage: DetectStage) => void = () => undefined): Promise<FaceBox[]> {
  const origWidth = Math.max(1, image.width);
  const origHeight = Math.max(1, image.height);
  try {
    const { ort, session } = await loadYuNet(onStage);
    onStage({ state: "detecting" });
    await afterPaint();
    const scale = Math.min(YUNET_INPUT_SIZE / origWidth, YUNET_INPUT_SIZE / origHeight);
    const drawW = Math.max(1, Math.round(origWidth * scale));
    const drawH = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = YUNET_INPUT_SIZE;
    canvas.height = YUNET_INPUT_SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, YUNET_INPUT_SIZE, YUNET_INPUT_SIZE);
    ctx.drawImage(image, 0, 0, drawW, drawH);
    const pixels = ctx.getImageData(0, 0, YUNET_INPUT_SIZE, YUNET_INPUT_SIZE).data;
    canvas.width = 0;
    canvas.height = 0;

    const inputData = rgbaToYuNetInput(pixels, YUNET_INPUT_SIZE);
    const tensor = new ort.Tensor("float32", inputData, [1, 3, YUNET_INPUT_SIZE, YUNET_INPUT_SIZE]);
    const outputs = await session.run({ [session.inputNames[0]]: tensor });
    tensor.dispose();

    const boxes = decodeYuNetOutputs(outputs as Record<string, { data: ArrayLike<number> }>, {
      scale,
      origWidth,
      origHeight,
    });
    for (const out of Object.values(outputs)) out.dispose();
    return boxes;
  } catch {
    const Detector = (window as unknown as { FaceDetector?: NativeFaceDetectorCtor }).FaceDetector;
    if (!Detector) return [];
    const faces = await new Detector({ fastMode: true }).detect(image);
    return faces.map((face) => ({ ...face.boundingBox, score: 1 }));
  }
}
