import type { ToolId } from "./types";

export const extensionParam = "extension";

export const deliveryLimit = 512 * 1024 * 1024;

export const textTools = ["word-counter", "case-converter", "text-cleaner"] as const satisfies readonly ToolId[];

export const pageTools = ["site-inspector", "seo-preview"] as const satisfies readonly ToolId[];

export type ExtensionProblem = "download" | "tooBig";

export type Target = ToolId | "home";

export type Delivery =
  | { type: "waiting" }
  | { type: "open"; tool: Target; files: File[] }
  | { type: "text"; tool: Target; text: string }
  | { type: "problem"; problem: ExtensionProblem };

const channel = "frikit-extension";

export function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null;
}

export function fromExtension(delivery: Delivery) {
  return { channel, from: "extension", ...delivery };
}

export function pageReady() {
  return { channel, from: "page", type: "ready" };
}

export function isFromExtension(data: unknown): data is Record<string, unknown> {
  return isRecord(data) && data.channel === channel && data.from === "extension";
}

export function isPageReady(data: unknown) {
  return isRecord(data) && data.channel === channel && data.from === "page" && data.type === "ready";
}
