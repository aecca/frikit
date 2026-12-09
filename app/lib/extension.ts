import { deliveryLimit, type ExtensionProblem, extensionParam, isFromExtension, isRecord, pageReady, pageTools, textTools } from "./extension-channel";
import { isKind } from "./file-kinds";
import { isToolId, toolById } from "./registry";
import { inputsOf, type ToolInfo } from "./types";
import { webAddress } from "./web-url";

export type Arrival = { files: File[]; tool?: ToolInfo } | { text: string; tool: ToolInfo } | { problem: ExtensionProblem };

const textLimit = 1_000_000;
const addressLimit = 2048;
const firstAnswer = 3000;
const heartbeat = 15_000;
const takesText = new Set<string>(textTools);
const takesPage = new Set<string>(pageTools);

function isProblem(problem: unknown): problem is ExtensionProblem {
  return problem === "download" || problem === "tooBig";
}

function filesArrival(tool: unknown, files: unknown): Arrival | null {
  if (!Array.isArray(files) || files.length !== 1) return null;
  const [file]: unknown[] = files;
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > deliveryLimit) return { problem: "tooBig" };
  if (tool === "home") return { files: [file] };
  if (typeof tool !== "string" || !isToolId(tool)) return null;
  const info = toolById(tool);
  return inputsOf(info.input).some((kind) => isKind(file, kind)) ? { files: [file], tool: info } : { files: [file] };
}

function textArrival(tool: unknown, text: unknown): Arrival | null {
  if (typeof tool !== "string" || !isToolId(tool) || typeof text !== "string" || !text.trim()) return null;
  if (takesText.has(tool) && text.length <= textLimit) return { text, tool: toolById(tool) };
  if (takesPage.has(tool) && text.length <= addressLimit && webAddress(text)) return { text, tool: toolById(tool) };
  return null;
}

function arrivalOf(data: Record<string, unknown>): Arrival | null {
  if (data.type === "problem") return isProblem(data.problem) ? { problem: data.problem } : null;
  if (data.type === "open") return filesArrival(data.tool, data.files);
  if (data.type === "text") return textArrival(data.tool, data.text);
  return null;
}

export function readDelivery(data: unknown): Arrival | "waiting" | null {
  if (!isFromExtension(data)) return null;
  if (data.type === "waiting") return "waiting";
  return arrivalOf(data) ?? { problem: "download" };
}

export function problemFrom(state: unknown): ExtensionProblem | undefined {
  return isRecord(state) && isProblem(state.extension) ? state.extension : undefined;
}

export function withoutExtension(href: string) {
  const url = new URL(href);
  url.searchParams.delete(extensionParam);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function awaitExtension(on: { waiting: () => void; arrived: (arrival: Arrival) => void; absent: () => void }) {
  if (!new URLSearchParams(window.location.search).has(extensionParam)) return () => undefined;
  let heard = false;
  let silence = setTimeout(quiet, firstAnswer);

  function stop() {
    clearTimeout(silence);
    window.removeEventListener("message", listen);
  }

  function quiet() {
    stop();
    if (heard) on.arrived({ problem: "download" });
    else on.absent();
  }

  function listen(event: MessageEvent) {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const delivery = readDelivery(event.data);
    if (delivery === null) return;
    if (delivery !== "waiting") {
      stop();
      on.arrived(delivery);
      return;
    }
    clearTimeout(silence);
    silence = setTimeout(quiet, heartbeat);
    if (heard) return;
    heard = true;
    on.waiting();
  }

  window.addEventListener("message", listen);
  window.postMessage(pageReady(), window.location.origin);
  return stop;
}
