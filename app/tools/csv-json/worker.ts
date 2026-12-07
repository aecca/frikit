import { type Delimiter, type Reading, readSource } from "./logic";

export type Job = { text: string; delimiter: Delimiter | null; header: boolean | null; output: Delimiter };

self.onmessage = ({ data }: MessageEvent<Job>) => {
  self.postMessage(
    readSource(data.text, {
      delimiter: data.delimiter ?? undefined,
      header: data.header ?? undefined,
      output: data.output,
    }) satisfies Reading,
  );
};
