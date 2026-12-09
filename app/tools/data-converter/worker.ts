import { type Converted, convertText, type DataFormat } from "./logic";

export type Job = { input: string; chosen: DataFormat | null; to: DataFormat; loads: number };

self.onmessage = ({ data }: MessageEvent<Job>) => {
  self.postMessage(convertText(data.input, data.chosen, data.to) satisfies Converted);
};
