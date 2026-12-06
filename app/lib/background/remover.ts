import { encodeCanvas, paint } from "~/lib/image";
import { threadCount } from "~/lib/threads";
import { fetchVendorFiles, vendorSize, vendorUrl } from "~/lib/vendor";
import { downloads, type Format, type Provider, runtimeFiles } from "./engine";
import type { Command, Cutout, Problem, Reply } from "./worker";

type Result = { cutout: Cutout } | { problem: Problem };

type Remover = { provider: Provider; cut: (file: Blob) => Promise<Result>; close: () => void };

let detected: Promise<Provider> | undefined;

async function detect(): Promise<Provider> {
  if (!("gpu" in navigator)) return "wasm";
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return adapter && !adapter.info?.isFallbackAdapter ? "webgpu" : "wasm";
  } catch {
    return "wasm";
  }
}

function chooseProvider() {
  detected ??= detect();
  return detected;
}

export async function downloadSize() {
  return vendorSize(downloads(await chooseProvider()));
}

export async function openRemover({
  signal,
  onProgress,
  onPreparing,
}: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
  onPreparing: () => void;
}): Promise<Remover> {
  const provider = await chooseProvider();
  const [binary, model] = await fetchVendorFiles(downloads(provider), { onProgress, signal });
  signal.throwIfAborted();
  onPreparing();
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<string, (result: Result) => void>();
  let closed = false;

  function close() {
    closed = true;
    worker.terminate();
    for (const settle of waiting.values()) settle({ problem: "failed" });
    waiting.clear();
  }

  let stop = () => {};
  const ready = new Promise<Provider>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    stop = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    worker.addEventListener("error", () => {
      reject(new Error("The worker stopped"));
      close();
    });
    worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      if (data.type === "ready") resolve(data.provider);
      else if (data.type === "broken") reject(new Error("The model could not be loaded"));
      else {
        const settle = waiting.get(data.id);
        waiting.delete(data.id);
        settle?.("cutout" in data ? { cutout: data.cutout } : { problem: data.problem });
      }
    });
  });

  const command: Command = {
    type: "load",
    provider,
    glue: new URL(vendorUrl(runtimeFiles[provider].glue), location.href).href,
    binary,
    model,
    threads: threadCount(navigator.hardwareConcurrency, crossOriginIsolated),
  };
  worker.postMessage(command, [binary.buffer, model.buffer]);
  try {
    const used = await ready;
    return {
      provider: used,
      cut: (file) =>
        closed
          ? Promise.resolve({ problem: "failed" })
          : new Promise((resolve) => {
              const id = crypto.randomUUID();
              waiting.set(id, resolve);
              worker.postMessage({ type: "cut", id, file } satisfies Command);
            }),
      close,
    };
  } catch (error) {
    close();
    throw error;
  } finally {
    stop();
  }
}

export async function flatten(cutout: Blob, color: string, format: Format) {
  const bitmap = await createImageBitmap(cutout);
  const canvas = paint(bitmap, bitmap.width, bitmap.height, color);
  bitmap.close();
  try {
    return await encodeCanvas(canvas, format, format === "jpeg" ? 0.92 : undefined);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
