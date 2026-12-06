import { threadCount } from "~/lib/threads";
import { fetchVendorFiles, vendorSize, vendorUrl } from "~/lib/vendor";
import { downloads, type OcrBox, runtimeFiles } from "./engine";
import type { Command, Problem, Reply } from "./worker";

export type OcrResult = { text: string; boxes: OcrBox[] } | { problem: Problem };

export type OcrReader = {
  read: (file: Blob, turns: number, onProgress: (done: number, total: number) => void) => Promise<OcrResult>;
  close: () => void;
};

export function ocrDownloadSize() {
  return vendorSize(downloads);
}

export async function openOcrReader({
  signal,
  onProgress,
  onPreparing,
}: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
  onPreparing: () => void;
}): Promise<OcrReader> {
  const [binary, detector, recognizer, dictionary] = await fetchVendorFiles(downloads, { onProgress, signal });
  signal.throwIfAborted();
  onPreparing();
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<string, { settle: (result: OcrResult) => void; onProgress: (done: number, total: number) => void }>();
  let closed = false;

  function close() {
    closed = true;
    worker.terminate();
    for (const { settle } of waiting.values()) settle({ problem: "failed" });
    waiting.clear();
  }

  let stop = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    stop = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    worker.addEventListener("error", () => {
      reject(new Error("The worker stopped"));
      close();
    });
    worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      if (data.type === "ready") resolve();
      else if (data.type === "broken") reject(new Error("The model could not be loaded"));
      else if (data.type === "progress") waiting.get(data.id)?.onProgress(data.done, data.total);
      else {
        const job = waiting.get(data.id);
        waiting.delete(data.id);
        job?.settle("text" in data ? { text: data.text, boxes: data.boxes } : { problem: data.problem });
      }
    });
  });

  const command: Command = {
    type: "load",
    glue: new URL(vendorUrl(runtimeFiles.glue), location.href).href,
    binary,
    detector,
    recognizer,
    dictionary,
    threads: threadCount(navigator.hardwareConcurrency, crossOriginIsolated, 8),
  };
  worker.postMessage(command, [binary.buffer, detector.buffer, recognizer.buffer, dictionary.buffer]);
  try {
    await ready;
    return {
      read: (file, turns, onProgress) =>
        closed
          ? Promise.resolve({ problem: "failed" })
          : new Promise((settle) => {
              const id = crypto.randomUUID();
              waiting.set(id, { settle, onProgress });
              worker.postMessage({ type: "read", id, file, turns } satisfies Command);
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
