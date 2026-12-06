import { algorithms, type Digests, workerGroups } from "./logic";
import type { Command, Reply } from "./worker";

export function hashFile(
  file: Blob,
  {
    signal,
    onProgress,
    onDigests,
  }: { signal: AbortSignal; onProgress: (fraction: number) => void; onDigests: (digests: Digests) => void },
) {
  return new Promise<Digests>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const groups = workerGroups(algorithms, navigator.hardwareConcurrency || 1);
    const total = file.size * algorithms.length;
    const done = groups.map(() => 0);
    const workers: Worker[] = [];
    const results: Digests = {};
    let finished = 0;
    let shown = -1;

    function stop() {
      signal.removeEventListener("abort", abort);
      for (const worker of workers) worker.terminate();
    }

    function abort() {
      stop();
      reject(signal.reason);
    }

    function fail() {
      stop();
      reject(new Error("The file could not be read"));
    }

    function progress(index: number, bytes: number) {
      done[index] = bytes * groups[index].length;
      const step = total > 0 ? Math.floor((done.reduce((sum, value) => sum + value, 0) / total) * 1000) : 1000;
      if (step === shown) return;
      shown = step;
      onProgress(step / 1000);
    }

    signal.addEventListener("abort", abort, { once: true });
    groups.forEach((group, index) => {
      const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      workers.push(worker);
      worker.addEventListener("error", fail);
      worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
        if (data.type === "failed") {
          fail();
          return;
        }
        if (data.type === "progress") {
          progress(index, data.done);
          return;
        }
        worker.terminate();
        progress(index, file.size);
        Object.assign(results, data.digests);
        onDigests(data.digests);
        finished += 1;
        if (finished < groups.length) return;
        stop();
        resolve(results);
      });
      worker.postMessage({ file, algorithms: group } satisfies Command);
    });
  });
}
