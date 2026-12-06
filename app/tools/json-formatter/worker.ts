import { formatJson, type JsonResult, type Spacing } from "~/lib/json";

export type Job = { text: string; spacing: Spacing; sortKeys: boolean };

self.onmessage = ({ data }: MessageEvent<Job>) => {
  self.postMessage(formatJson(data.text, data.spacing, data.sortKeys) satisfies JsonResult);
};
