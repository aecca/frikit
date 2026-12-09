import type { LayoutPage } from "./layout";
import type { PageLines } from "./lines";
import type { RedactBox } from "./redact";
import type { CompressLevel, EngineJobs, EngineReply, EngineRequest, JobType, PdfFault } from "./types";
import type { SourceDocument } from "./word";

class PdfEngineError extends Error {
  constructor(readonly fault: PdfFault) {
    super(fault);
    this.name = "PdfEngineError";
  }
}

export function faultOf(error: unknown): PdfFault {
  return error instanceof PdfEngineError ? error.fault : "failed";
}

type Job = {
  resolve: (result: unknown) => void;
  reject: (reason: unknown) => void;
  onProgress?: (value: number) => void;
};

type PdfEngine = {
  inspect: (file: Blob) => Promise<EngineJobs["inspect"]["output"]>;
  compress: (file: Blob, level: CompressLevel, onProgress: (value: number) => void) => Promise<Uint8Array | null>;
  protect: (file: Blob, password: string) => Promise<Uint8Array>;
  unlock: (file: Blob, password?: string) => Promise<Uint8Array>;
  text: (file: Blob) => Promise<string[]>;
  word: (file: Blob, onProgress: (value: number) => void) => Promise<SourceDocument>;
  render: (file: Blob, page: number, longest: number) => Promise<Uint8Array>;
  docx: (file: Blob) => Promise<EngineJobs["docx"]["output"]>;
  layout: (file: Blob, onProgress: (value: number) => void) => Promise<LayoutPage[]>;
  lines: (file: Blob, page: number) => Promise<PageLines>;
  redact: (file: Blob, boxes: RedactBox[]) => Promise<Uint8Array>;
  loadCodecs: () => Promise<null>;
  close: () => void;
};

export const engineBytes = 10_416_688;

type OpenOptions = {
  signal: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
  onPreparing?: () => void;
};

export async function openPdfEngine({ signal, onProgress, onPreparing }: OpenOptions): Promise<PdfEngine> {
  const jobs = new Map<number, Job>();
  let worker: Promise<Worker> | undefined;
  let current: Worker | undefined;
  let lastId = 0;
  let opening = true;

  function stop() {
    current?.terminate();
    current = undefined;
    worker = undefined;
    for (const job of jobs.values()) job.reject(new PdfEngineError("failed"));
    jobs.clear();
  }

  function start() {
    return new Promise<Worker>((resolve, reject) => {
      const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "mupdf" });
      current = started;
      started.onmessage = (event: MessageEvent<EngineReply>) => {
        const reply = event.data;
        if (reply.type === "loading") {
          const total = reply.total || engineBytes;
          if (opening) onProgress?.(Math.min(reply.loaded, total), total);
          return;
        }
        if (reply.type === "starting") {
          if (opening) onPreparing?.();
          return;
        }
        if (reply.type === "ready") return resolve(started);
        if (reply.type === "failed") {
          stop();
          return reject(new PdfEngineError("failed"));
        }
        const job = jobs.get(reply.id);
        if (!job) return;
        if (reply.type === "progress") return job.onProgress?.(reply.value);
        jobs.delete(reply.id);
        if (reply.type === "done") return job.resolve(reply.result);
        job.reject(new PdfEngineError(reply.fault));
        if (reply.fault === "failed") stop();
      };
      started.onerror = (event) => {
        event.preventDefault();
        stop();
        reject(new PdfEngineError("failed"));
      };
    });
  }

  async function run<K extends JobType>(type: K, input: EngineJobs[K]["input"], onProgress?: (value: number) => void) {
    worker ??= start();
    const ready = await worker;
    lastId += 1;
    const id = lastId;
    return new Promise<EngineJobs[K]["output"]>((resolve, reject) => {
      jobs.set(id, { resolve: (result) => resolve(result as EngineJobs[K]["output"]), reject, onProgress });
      ready.postMessage({ id, type, ...input } as EngineRequest);
    });
  }

  worker = start();
  const abort = () => stop();
  signal.addEventListener("abort", abort, { once: true });
  try {
    await Promise.race([
      worker,
      new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    ]);
  } finally {
    opening = false;
    signal.removeEventListener("abort", abort);
  }

  return {
    inspect: (file) => run("inspect", { file }),
    compress: (file, level, onProgress) => run("compress", { file, level }, onProgress),
    protect: (file, password) => run("protect", { file, password }),
    unlock: (file, password) => run("unlock", { file, password }),
    text: (file) => run("text", { file }),
    word: (file, onProgress) => run("word", { file }, onProgress),
    render: (file, page, longest) => run("render", { file, page, longest }),
    docx: (file) => run("docx", { file }),
    layout: (file, onProgress) => run("layout", { file }, onProgress),
    lines: (file, page) => run("lines", { file, page }),
    redact: (file, boxes) => run("redact", { file, boxes }),
    loadCodecs: () => run("codecs", {}),
    close: stop,
  };
}
