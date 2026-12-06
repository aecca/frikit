import { type Job, type Outcome, runRegex } from "./logic";

export type Request = { id: number; job: Job };

export type Reply = { id: number; outcome: Outcome };

self.addEventListener("message", ({ data }: MessageEvent<Request>) => {
  self.postMessage({ id: data.id, outcome: runRegex(data.job) } satisfies Reply);
});
