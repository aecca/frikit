import type { ExtensionProblem, Target } from "../app/lib/extension-channel";

export const portName = "frikit";

export const chunkSize = 8 * 1024 * 1024;

export type FromWorker =
  | { type: "text"; tool: Target; text: string }
  | { type: "file"; tool: Target; name: string; mime: string; size: number }
  | { type: "chunk"; data: string }
  | { type: "problem"; problem: ExtensionProblem };

export type FromScript = { type: "start"; token: string } | { type: "next" };

export function gather(batch = 64 * 1024 * 1024) {
  let saved = new Blob([]);
  let parts: Uint8Array<ArrayBuffer>[] = [];
  let held = 0;
  let size = 0;
  return {
    size: () => size,
    add(bytes: Uint8Array<ArrayBuffer>) {
      parts.push(bytes);
      held += bytes.byteLength;
      size += bytes.byteLength;
      if (held < batch) return;
      saved = new Blob([saved, ...parts]);
      parts = [];
      held = 0;
    },
    file: (name: string, type: string) => new File([saved, ...parts], name, { type }),
  };
}
