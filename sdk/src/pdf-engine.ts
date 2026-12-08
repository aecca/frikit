import { Worker } from "node:worker_threads";
import { FrikitError } from "./contract";

type Reply =
  | { type: "ready" }
  | { type: "unavailable"; message: string }
  | { type: "progress"; id: number; value: number }
  | { type: "done"; id: number; result: Uint8Array | null }
  | { type: "error"; id: number; fault: string; message: string };

type Pending = {
  resolve: (result: Uint8Array | null) => void;
  reject: (error: FrikitError) => void;
  progress: (value: number) => void;
};

export const pdfNeeds = ["mupdf", "@jsquash/jpeg", "@jsquash/resize"];

const faults: Record<string, FrikitError> = {
  password: new FrikitError("encrypted", "The PDF has a password. Remove it first, for example with frikit's PDF unlock page."),
  "wrong-password": new FrikitError("encrypted", "The PDF has a password. Remove it first, for example with frikit's PDF unlock page."),
  broken: new FrikitError("broken_file", "The file isn't a PDF or it is damaged."),
};

function reasonOf(signal: AbortSignal) {
  return signal.reason instanceof FrikitError ? signal.reason : new FrikitError("cancelled", "The call was cancelled.");
}

export class PdfEngine {
  private readonly script: string;
  private worker: Worker | undefined;
  private readonly pending = new Map<number, Pending>();
  private next = 1;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(script: string) {
    this.script = script;
  }

  private start() {
    const worker = new Worker(this.script);
    worker.unref();
    worker.on("message", (reply: Reply) => {
      if (reply.type === "ready") return;
      if (reply.type === "unavailable") {
        this.stop(
          worker,
          new FrikitError("unavailable", `This tool needs ${pdfNeeds.join(", ")}, which could not be loaded: ${reply.message}`, { needs: pdfNeeds }),
        );
        return;
      }
      const job = this.pending.get(reply.id);
      if (!job) return;
      if (reply.type === "progress") job.progress(reply.value);
      else if (reply.type === "done") job.resolve(reply.result);
      else job.reject(faults[reply.fault] ?? new FrikitError("failed", `The PDF could not be processed: ${reply.message}`));
    });
    worker.on("error", (error) =>
      this.stop(worker, new FrikitError("failed", `The PDF engine stopped: ${error instanceof Error ? error.message : String(error)}`)),
    );
    worker.on("exit", () => this.stop(worker, new FrikitError("failed", "The PDF engine stopped.")));
    return worker;
  }

  private stop(worker: Worker, error: FrikitError) {
    if (this.worker !== worker) return;
    this.worker = undefined;
    void worker.terminate();
    for (const job of this.pending.values()) job.reject(error);
    this.pending.clear();
  }

  compress(path: string, level: "recommended" | "strong", signal: AbortSignal, progress: (value: number) => void) {
    const run = () =>
      new Promise<Uint8Array | null>((resolve, reject) => {
        if (signal.aborted) {
          reject(reasonOf(signal));
          return;
        }
        this.worker ??= this.start();
        const worker = this.worker;
        const id = this.next++;
        const onAbort = () => this.stop(worker, reasonOf(signal));
        const settle = () => {
          this.pending.delete(id);
          signal.removeEventListener("abort", onAbort);
          if (this.pending.size === 0) worker.unref();
        };
        this.pending.set(id, {
          resolve: (result) => {
            settle();
            resolve(result);
          },
          reject: (error) => {
            settle();
            reject(error);
          },
          progress,
        });
        signal.addEventListener("abort", onAbort, { once: true });
        worker.ref();
        worker.postMessage({ id, type: "compress", path, level });
      });
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  close() {
    if (this.worker) this.stop(this.worker, new FrikitError("cancelled", "The server is closing."));
  }
}
