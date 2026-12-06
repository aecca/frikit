import type { Code } from "./logic";

export type ReadProblem = "unreadable" | "failed";

export type ReaderRequest = { id: number; file: Blob; preview: boolean } | { id: number; frame: ImageBitmap };

export type ReaderReply = { id: number; codes: Code[]; preview?: Blob } | { id: number; problem: ReadProblem };

export type FileRead = { codes: Code[]; preview?: Blob };

export class ReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem);
    this.name = "ReadError";
  }
}

type Pending = { resolve: (read: FileRead) => void; reject: (reason: unknown) => void };

export type Reader = {
  readFile(file: Blob, preview: boolean): Promise<FileRead>;
  readFrame(frame: ImageBitmap): Promise<Code[]>;
  close(): void;
};

export function createReader(): Reader {
  const pending = new Map<number, Pending>();
  let worker: Worker | undefined;
  let lastId = 0;

  function failAll() {
    for (const { reject } of pending.values()) reject(new ReadError("failed"));
    pending.clear();
  }

  function start() {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "qr-scanner" });
    started.onmessage = (event: MessageEvent<ReaderReply>) => {
      const reply = event.data;
      const job = pending.get(reply.id);
      if (!job) return;
      pending.delete(reply.id);
      if ("codes" in reply) job.resolve({ codes: reply.codes, preview: reply.preview });
      else job.reject(new ReadError(reply.problem));
    };
    started.onerror = (event) => {
      event.preventDefault();
      started.terminate();
      if (worker === started) worker = undefined;
      failAll();
    };
    return started;
  }

  function send(message: { file: Blob; preview: boolean } | { frame: ImageBitmap }, transfer: Transferable[]) {
    return new Promise<FileRead>((resolve, reject) => {
      lastId += 1;
      pending.set(lastId, { resolve, reject });
      worker ??= start();
      worker.postMessage({ id: lastId, ...message } satisfies ReaderRequest, transfer);
    });
  }

  return {
    readFile: (file, preview) => send({ file, preview }, []),
    readFrame: (frame) => send({ frame }, [frame]).then((read) => read.codes),
    close() {
      worker?.terminate();
      worker = undefined;
      failAll();
    },
  };
}
