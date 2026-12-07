import { useBrowserValue } from "./browser";

export type ShareOutcome = "shared" | "cancelled" | "blocked";

export function canShareFiles(files: File[]) {
  return typeof navigator.canShare === "function" && navigator.canShare({ files });
}

export function useCanShare(name: string, type: string) {
  return useBrowserValue(() => canShareFiles([new File([], name, { type })]), false);
}

export async function shareFiles(files: File[], title: string): Promise<ShareOutcome> {
  try {
    await navigator.share({ files, title });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    if (error instanceof DOMException && error.name === "NotAllowedError") return "blocked";
    throw error;
  }
}
