import { type Job, type Outcome, timeLimit } from "./logic";
import type { Reply, Request } from "./worker";

export class RegexTimeout extends Error {}

export type Runner = { run: (job: Job, signal?: AbortSignal) => Promise<Outcome>; close: () => void };

export function createRunner(): Runner {
  let worker: Worker | null = null;
  let pending: ((error: Error) => void) | null = null;
  let nextId = 0;

  function stop() {
    worker?.terminate();
    worker = null;
  }

  function run(job: Job, signal?: AbortSignal) {
    if (pending) {
      stop();
      pending(new DOMException("Replaced by a newer search", "AbortError"));
    }
    const id = ++nextId;
    return new Promise<Outcome>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      const current = worker;
      const timer = setTimeout(() => {
        stop();
        settle(new RegexTimeout("The search took too long"));
      }, timeLimit);
      const listen = ({ data }: MessageEvent<Reply>) => {
        if (data.id === id) settle(null, data.outcome);
      };
      const fail = () => {
        stop();
        settle(new Error("The search stopped"));
      };
      const abort = () => {
        stop();
        settle(new DOMException("Aborted", "AbortError"));
      };

      function settle(error: Error | null, outcome?: Outcome) {
        clearTimeout(timer);
        current.removeEventListener("message", listen);
        current.removeEventListener("error", fail);
        signal?.removeEventListener("abort", abort);
        if (pending === settle) pending = null;
        if (outcome) resolve(outcome);
        else reject(error);
      }

      pending = settle;
      signal?.addEventListener("abort", abort, { once: true });
      current.addEventListener("message", listen);
      current.addEventListener("error", fail);
      current.postMessage({ id, job } satisfies Request);
    });
  }

  function close() {
    stop();
    pending?.(new DOMException("Closed", "AbortError"));
  }

  return { run, close };
}
