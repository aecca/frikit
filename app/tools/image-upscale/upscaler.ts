import { threadCount } from "~/lib/threads";
import { fetchVendorFiles, vendorSize, vendorUrl } from "~/lib/vendor";
import { downloads, type Plan, type Provider, runtimeFiles } from "./logic";
import type { Command, Reply, Upscaled } from "./worker";

export type Outcome = { upscaled: Upscaled } | { failed: true } | { cancelled: true };

export type Job = { done: Promise<Outcome>; cancel: () => void };

export type Upscaler = {
  provider: Provider;
  upscale: (bitmap: ImageBitmap, plan: Plan, mime: string, onProgress: (done: number, total: number) => void) => Job;
  close: () => void;
};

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

export async function openUpscaler({
  signal,
  onProgress,
  onPreparing,
}: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
  onPreparing: () => void;
}): Promise<Upscaler> {
  const provider = await chooseProvider();
  const [binary, double, quadruple] = await fetchVendorFiles(downloads(provider), { onProgress, signal });
  signal.throwIfAborted();
  onPreparing();
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const jobs = new Map<string, { settle: (outcome: Outcome) => void; onProgress: (done: number, total: number) => void }>();
  let closed = false;

  function settle(id: string, outcome: Outcome) {
    const job = jobs.get(id);
    jobs.delete(id);
    job?.settle(outcome);
  }

  function close() {
    closed = true;
    worker.terminate();
    for (const id of [...jobs.keys()]) settle(id, { cancelled: true });
  }

  let stop = () => {};
  const ready = new Promise<Provider>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    stop = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    worker.addEventListener("error", () => {
      reject(new Error("The worker stopped"));
      for (const id of [...jobs.keys()]) settle(id, { failed: true });
    });
    worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      if (data.type === "ready") resolve(data.provider);
      else if (data.type === "broken") reject(new Error("The model could not be loaded"));
      else if (data.type === "progress") jobs.get(data.id)?.onProgress(data.done, data.total);
      else if (data.type === "done") settle(data.id, { upscaled: data.upscaled });
      else if (data.type === "failed") settle(data.id, { failed: true });
      else settle(data.id, { cancelled: true });
    });
  });

  const command: Command = {
    type: "load",
    provider,
    glue: new URL(vendorUrl(runtimeFiles[provider].glue), location.href).href,
    binary,
    models: { 2: double, 4: quadruple },
    threads: threadCount(navigator.hardwareConcurrency, crossOriginIsolated),
  };
  worker.postMessage(command, [binary.buffer, double.buffer, quadruple.buffer]);
  try {
    const used = await ready;
    return {
      provider: used,
      upscale: (bitmap, plan, mime, onProgress) => {
        if (closed) {
          bitmap.close();
          return { done: Promise.resolve({ cancelled: true }), cancel: () => undefined };
        }
        const id = crypto.randomUUID();
        const done = new Promise<Outcome>((resolve) => jobs.set(id, { settle: resolve, onProgress }));
        worker.postMessage({ type: "upscale", id, bitmap, plan, mime } satisfies Command, [bitmap]);
        return { done, cancel: () => worker.postMessage({ type: "cancel", id } satisfies Command) };
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  } finally {
    stop();
  }
}
