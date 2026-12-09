import type { LayoutPage } from "./layout";
import type { PageLines } from "./lines";
import type { RedactBox } from "./redact";
import type { SourceDocument } from "./word";

export type CompressLevel = "recommended" | "strong";

export type PdfFault = "password" | "wrong-password" | "broken" | "failed";

export type PdfLock = "none" | "restrictions" | "password";

export type EngineJobs = {
  inspect: { input: { file: Blob }; output: { lock: PdfLock; pages: number | null } };
  compress: { input: { file: Blob; level: CompressLevel }; output: Uint8Array | null };
  protect: { input: { file: Blob; password: string }; output: Uint8Array };
  unlock: { input: { file: Blob; password?: string }; output: Uint8Array };
  text: { input: { file: Blob }; output: string[] };
  word: { input: { file: Blob }; output: SourceDocument };
  render: { input: { file: Blob; page: number; longest: number }; output: Uint8Array };
  docx: { input: { file: Blob }; output: { data: Uint8Array; pages: number; fonts: string[] } };
  layout: { input: { file: Blob }; output: LayoutPage[] };
  lines: { input: { file: Blob; page: number }; output: PageLines };
  redact: { input: { file: Blob; boxes: RedactBox[] }; output: Uint8Array };
  codecs: { input: object; output: null };
};

export type JobType = keyof EngineJobs;

export type EngineRequest = { [K in JobType]: { id: number; type: K } & EngineJobs[K]["input"] }[JobType];

export type EngineReply =
  | { type: "loading"; loaded: number; total: number }
  | { type: "starting" }
  | { type: "ready" }
  | { type: "failed" }
  | { type: "progress"; id: number; value: number }
  | { type: "done"; id: number; result: EngineJobs[JobType]["output"] }
  | { type: "error"; id: number; fault: PdfFault };
