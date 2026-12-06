import { convertMedia } from "~/lib/media/client";
import { sourceRate } from "~/lib/media/resample";
import { readWavLayout } from "~/lib/media/wav";
import { threadCount } from "~/lib/threads";
import { fetchVendorFiles, vendorSize, vendorUrl } from "~/lib/vendor";
import { downloads, modelFiles, runtimeFiles, type Segment } from "./logic";
import type { Command, Problem, Reply } from "./worker";

type Outcome = { reached: number; stopped: boolean } | { problem: Problem };
export type Job = {
  audio: Blob;
  from: number;
  language: string | null;
  onLanguage: (language: string) => void;
  onProgress: (reached: number) => void;
  onSegments: (segments: Segment[], reached: number) => void;
};

type Transcriber = {
  transcribe: (job: Job) => { done: Promise<Outcome>; stop: () => void };
  close: () => void;
};

export function downloadSize() {
  return vendorSize(downloads);
}

export async function readAudio(file: File, options: { signal: AbortSignal; onProgress: (value: number | null) => void }) {
  const { file: audio } = await convertMedia(
    file,
    { container: "wav", video: false, audio: { codec: "pcm-s16", channels: 1, sampleRate: sourceRate } },
    options,
  );
  const layout = readWavLayout(new Uint8Array(await audio.slice(0, 65536).arrayBuffer()), audio.size);
  return { audio, duration: layout ? layout.frames / layout.sampleRate : 0 };
}

type Listener = { job: Job; settle: (outcome: Outcome) => void };

export async function openTranscriber({
  signal,
  onProgress,
  onPreparing,
}: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
  onPreparing: () => void;
}): Promise<Transcriber> {
  const [binary, ...data] = await fetchVendorFiles(downloads, { onProgress, signal });
  signal.throwIfAborted();
  onPreparing();
  const files = Object.fromEntries(Object.keys(modelFiles).map((name, index) => [name, data[index]]));
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const listeners = new Map<string, Listener>();
  let closed = false;

  function close() {
    closed = true;
    worker.terminate();
    for (const { settle } of listeners.values()) settle({ problem: "failed" });
    listeners.clear();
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
    worker.addEventListener("message", ({ data: message }: MessageEvent<Reply>) => {
      if (message.type === "ready") resolve();
      else if (message.type === "broken") reject(new Error("The model could not be loaded"));
      else {
        const listener = listeners.get(message.id);
        if (!listener) return;
        if (message.type === "language") listener.job.onLanguage(message.language);
        else if (message.type === "progress") listener.job.onProgress(message.reached);
        else if (message.type === "segments") listener.job.onSegments(message.segments, message.reached);
        else {
          listeners.delete(message.id);
          listener.settle(message.type === "failed" ? { problem: message.problem } : { reached: message.reached, stopped: message.stopped });
        }
      }
    });
  });

  const command: Command = {
    type: "load",
    glue: new URL(vendorUrl(runtimeFiles.glue), location.href).href,
    binary,
    files,
    threads: threadCount(navigator.hardwareConcurrency, crossOriginIsolated),
  };
  worker.postMessage(command, [binary.buffer, ...data.map((bytes) => bytes.buffer)]);
  try {
    await ready;
    return {
      transcribe(job) {
        const id = crypto.randomUUID();
        const done = closed
          ? Promise.resolve<Outcome>({ problem: "failed" })
          : new Promise<Outcome>((settle) => {
              listeners.set(id, { job, settle });
              worker.postMessage({ type: "transcribe", id, audio: job.audio, from: job.from, language: job.language } satisfies Command);
            });
        return { done, stop: () => worker.postMessage({ type: "stop", id } satisfies Command) };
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
