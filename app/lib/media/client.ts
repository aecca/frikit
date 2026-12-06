import { lockPrefix, type MediaMessage, type MediaRequest, storageFolder } from "./protocol";
import type { Converted, GifSettings, Joined, JoinRecipe, MediaInfo, MediaProblem, MediaSignature, Recipe } from "./types";

export class MediaError extends Error {
  constructor(readonly problem: MediaProblem) {
    super(problem);
    this.name = "MediaError";
  }
}

export function problemOf(error: unknown): MediaProblem {
  return error instanceof MediaError ? error.problem : "failed";
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

export function canProcessVideo() {
  return typeof VideoDecoder !== "undefined" && typeof VideoEncoder !== "undefined";
}

export function canProcessAudio() {
  return typeof AudioDecoder !== "undefined";
}

let session: string | undefined;
const stored = new WeakMap<Blob, string>();

function currentSession() {
  if (!session) {
    session = crypto.randomUUID();
    navigator.locks?.request(lockPrefix + session, () => new Promise<void>(() => {})).catch(() => undefined);
  }
  return session;
}

async function sessionFolder() {
  const root = await navigator.storage.getDirectory();
  const folder = await root.getDirectoryHandle(storageFolder, { create: true });
  return folder.getDirectoryHandle(currentSession(), { create: true });
}

async function removeStored(name: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await (await sessionFolder()).removeEntry(name);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

export function keepMedia(blob: Blob, name: string) {
  stored.delete(blob);
  return new File([blob], name, { type: blob.type });
}

export function releaseMedia(blob: Blob | undefined | null) {
  if (!blob) return;
  const name = stored.get(blob);
  if (!name) return;
  stored.delete(blob);
  void removeStored(name);
}

type Options = {
  signal?: AbortSignal;
  onMessage?: (message: MediaMessage) => void;
};

type Request = MediaRequest extends infer R ? (R extends MediaRequest ? Omit<R, "session"> : never) : never;

function run<T>(request: Request, { signal, onMessage }: Options = {}) {
  return new Promise<{ result: T; name?: string }>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    let name: string | undefined;
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "media" });
    const finish = () => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
    };
    const abort = () => {
      finish();
      if (name) void removeStored(name);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event: MessageEvent<MediaMessage>) => {
      const message = event.data;
      if (message.type === "stored") name = message.name;
      if (message.type === "done") {
        finish();
        resolve({ result: message.result as T, name });
        return;
      }
      if (message.type === "error") {
        finish();
        if (name) void removeStored(name);
        reject(new MediaError(message.problem));
        return;
      }
      onMessage?.(message);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      finish();
      reject(new MediaError(navigator.onLine ? "failed" : "offline"));
    };
    worker.postMessage({ ...request, session: currentSession() } as MediaRequest);
  });
}

function progressOf(onProgress?: (value: number | null) => void) {
  return (message: MediaMessage) => {
    if (message.type === "progress") onProgress?.(message.value);
  };
}

export async function inspectMedia(file: File, { signal }: { signal?: AbortSignal } = {}) {
  return (await run<MediaInfo>({ type: "inspect", file }, { signal })).result;
}

export async function convertMedia(
  file: File,
  recipe: Recipe,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (value: number | null) => void } = {},
) {
  const { result, name } = await run<Converted>({ type: "convert", file, recipe }, { signal, onMessage: progressOf(onProgress) });
  if (name && result.file) stored.set(result.file, name);
  return result;
}

export async function readWaveform(
  file: File,
  buckets: number,
  { signal, onPeaks }: { signal?: AbortSignal; onPeaks?: (peaks: Float32Array, progress: number) => void } = {},
) {
  const onMessage = (message: MediaMessage) => {
    if (message.type === "peaks") onPeaks?.(message.peaks, message.progress);
  };
  return (await run<Float32Array>({ type: "waveform", file, buckets: Math.max(1, Math.round(buckets)) }, { signal, onMessage })).result;
}

export async function readFrames(
  file: File,
  times: number[],
  width: number,
  { signal, onFrame }: { signal?: AbortSignal; onFrame: (index: number, bitmap: ImageBitmap) => void },
) {
  const onMessage = (message: MediaMessage) => {
    if (message.type === "frame") onFrame(message.index, message.bitmap);
  };
  await run<null>({ type: "frames", file, times, width }, { signal, onMessage });
}

export async function createGif(
  file: File,
  settings: GifSettings,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (value: number | null) => void } = {},
) {
  return (await run<Blob>({ type: "gif", file, settings }, { signal, onMessage: progressOf(onProgress) })).result;
}

export async function readSignature(file: File, { signal }: { signal?: AbortSignal } = {}) {
  return (await run<MediaSignature>({ type: "signature", file }, { signal })).result;
}

export async function joinMedia(
  files: File[],
  recipe: JoinRecipe,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (value: number | null) => void } = {},
) {
  const { result, name } = await run<Joined>({ type: "join", files, recipe }, { signal, onMessage: progressOf(onProgress) });
  if (name && result.file) stored.set(result.file, name);
  return result;
}
