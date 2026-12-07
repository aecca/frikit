import type { Command, ExportFormat, Reply } from "./worker";

export const resultLimit = 100_000;

export class Stopped extends Error {}

export class Unavailable extends Error {}

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

type Waiting = { id: number; resolve: (reply: Reply) => void; reject: (error: Error) => void };

export type Engine = ReturnType<typeof createEngine>;

export function createEngine() {
  let worker: Worker | null = null;
  let waiting: Waiting | null = null;
  let nextId = 0;
  let snapshot: Uint8Array | null = null;
  let sample = true;

  function stop(error: Error) {
    worker?.terminate();
    worker = null;
    const pending = waiting;
    waiting = null;
    pending?.reject(error);
  }

  function spawn() {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "sqlite" });
    started.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
      if (!waiting || waiting.id !== data.id) return;
      const { resolve } = waiting;
      waiting = null;
      resolve(data);
    });
    started.addEventListener("error", (event) => {
      event.preventDefault();
      stop(new Unavailable(event.message));
    });
    return started;
  }

  async function send(command: WithoutId<Command>, transfer: Transferable[] = []) {
    worker ??= spawn();
    const target = worker;
    const id = ++nextId;
    const reply = await new Promise<Reply>((resolve, reject) => {
      waiting = { id, resolve, reject };
      target.postMessage({ ...command, id }, transfer);
    });
    if (reply.type === "unavailable") {
      stop(new Unavailable());
      throw new Unavailable();
    }
    if ((reply.type === "ready" || reply.type === "result" || reply.type === "failed") && reply.snapshot) snapshot = reply.snapshot;
    return reply;
  }

  async function startSample() {
    const reply = await send({ type: "sample" });
    if (reply.type === "ready") {
      snapshot = null;
      sample = true;
    }
    return reply;
  }

  async function open(bytes: Uint8Array) {
    const kept = bytes.slice();
    const reply = await send({ type: "open", bytes }, [bytes.buffer]);
    if (reply.type === "ready") {
      snapshot = kept;
      sample = false;
    }
    return reply;
  }

  async function importFile(bytes: Uint8Array, fileName: string, locale: string) {
    const reply = await send({ type: "import", bytes, fileName, locale, fresh: sample }, [bytes.buffer]);
    if (reply.type === "ready") sample = false;
    return reply;
  }

  function run(sql: string) {
    return send({ type: "run", sql, limit: resultLimit });
  }

  async function file(format: ExportFormat | "sqlite") {
    const reply = await send(format === "sqlite" ? { type: "save" } : { type: "export", format });
    if (reply.type !== "file") throw new Error(reply.type === "failed" ? reply.message : reply.type);
    return reply.bytes;
  }

  async function cancel() {
    stop(new Stopped());
    if (!snapshot) return send({ type: "sample" });
    const copy = snapshot.slice();
    return send({ type: "open", bytes: copy }, [copy.buffer]);
  }

  function close() {
    stop(new Stopped());
  }

  return { startSample, open, importFile, run, file, cancel, close, isSample: () => sample };
}
