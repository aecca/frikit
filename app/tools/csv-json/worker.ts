import { type Conversion, convert, type Delimiter } from "./logic";

export type Job = { text: string; delimiter: Delimiter | null; header: boolean | null; output: Delimiter };

self.onmessage = ({ data }: MessageEvent<Job>) => {
  self.postMessage(
    convert(data.text, {
      delimiter: data.delimiter ?? undefined,
      header: data.header ?? undefined,
      output: data.output,
    }) satisfies Conversion,
  );
};
