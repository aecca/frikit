import type { Size } from "~/lib/geometry";
import { VendorDownloadError } from "~/lib/vendor";
import type { CodecProblem, CodecReply, CodecRequest, Encoded, Encoding } from "./types";

export class CodecError extends Error {
  constructor(readonly problem: CodecProblem) {
    super(problem);
    this.name = "CodecError";
  }
}

export function codecProblem(error: unknown): CodecProblem {
  if (error instanceof CodecError) return error.problem;
  return error instanceof VendorDownloadError && !navigator.onLine ? "offline" : "failed";
}

type Target = {
  format: Encoding;
  quality: number;
  reduceColors?: boolean;
  size?: (source: Size) => Size;
};

type Job = {
  id: number;
  file: Blob;
  target: Target;
  resolve: (result: Encoded) => void;
  reject: (reason: unknown) => void;
  detach: () => void;
};

const idleTime = 30_000;
const queue: Job[] = [];
let worker: Worker | undefined;
let running: Job | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let lastId = 0;

function stopWorker() {
  worker?.terminate();
  worker = undefined;
}

function settle(job: Job) {
  job.detach();
  if (running === job) running = undefined;
  pump();
}

function fail(job: Job, problem: CodecProblem) {
  if (problem !== "unreadable") stopWorker();
  job.reject(new CodecError(problem));
  settle(job);
}

function startWorker() {
  const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "codecs" });
  started.onmessage = (event: MessageEvent<CodecReply>) => {
    const reply = event.data;
    const job = running;
    if (!job || reply.id !== job.id) return;
    if (reply.type === "source") {
      const size = job.target.size?.(reply.size) ?? reply.size;
      started.postMessage({ type: "size", id: job.id, size } satisfies CodecRequest);
    } else if (reply.type === "error") {
      fail(job, reply.problem);
    } else {
      job.resolve(reply.result);
      settle(job);
    }
  };
  started.onerror = (event) => {
    event.preventDefault();
    if (running) fail(running, navigator.onLine ? "failed" : "offline");
    else stopWorker();
  };
  return started;
}

function pump() {
  clearTimeout(idle);
  if (running) return;
  const job = queue.shift();
  if (!job) {
    idle = setTimeout(stopWorker, idleTime);
    return;
  }
  running = job;
  worker ??= startWorker();
  const { format, quality, reduceColors = false, size } = job.target;
  const settings = { format, quality, reduceColors, sized: size !== undefined };
  worker.postMessage({ type: "encode", id: job.id, file: job.file, settings } satisfies CodecRequest);
}

export function encodeImage(file: Blob, target: Target, { signal }: { signal?: AbortSignal } = {}) {
  return new Promise<Encoded>((resolve, reject) => {
    const reason = () => signal?.reason ?? new DOMException("Aborted", "AbortError");
    if (signal?.aborted) {
      reject(reason());
      return;
    }
    const abort = () => {
      const index = queue.indexOf(job);
      if (index !== -1) queue.splice(index, 1);
      else if (running === job) stopWorker();
      else return;
      reject(reason());
      settle(job);
    };
    lastId += 1;
    const job: Job = { id: lastId, file, target, resolve, reject, detach: () => signal?.removeEventListener("abort", abort) };
    signal?.addEventListener("abort", abort, { once: true });
    queue.push(job);
    pump();
  });
}
