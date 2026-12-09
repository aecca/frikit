import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { asFrikitError, FrikitError, infoOf, type Progress, type ToolInfo, type ToolSpec } from "./contract";
import { Files, type FilesOptions } from "./files";
import { PdfEngine } from "./pdf-engine";
import { calendarTools } from "./tools/calendars";
import { documentTools } from "./tools/documents";
import { findToolsTool } from "./tools/find";
import { readInvoiceXml } from "./tools/invoice";
import { laborTools } from "./tools/labor";
import { moneyTools } from "./tools/money";
import { compressPdfTool } from "./tools/pdf";

export type FrikitOptions = FilesOptions & { timeoutMs?: number };

export type RunOptions = {
  signal?: AbortSignal;
  onProgress?: Progress;
  timeoutMs?: number;
};

export type Frikit = Awaited<ReturnType<typeof createFrikit>>;

export const version = "0.1.0";

const here = dirname(fileURLToPath(import.meta.url));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function abortedWith(signal: AbortSignal) {
  return new Promise<never>((_resolve, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

async function missingTool(name: string, available: string[], sameJob: string[]) {
  if (sameJob.length > 0) {
    return new FrikitError("not_found", `${name} is a frikit page. Call ${sameJob.join(" or ")} to do its job here.`, { tools: sameJob });
  }
  const { catalog, pageOf } = await import("./catalog");
  const entry = (await catalog()).find((tool) => tool.id === name);
  if (entry) {
    return new FrikitError("unavailable", `${name} only runs in a browser: open ${pageOf(entry, "es")}. It runs on the person's device there too.`, {
      runs: ["browser"],
      url: pageOf(entry, "es"),
    });
  }
  return new FrikitError("not_found", `There is no tool named ${name}. These run here: ${available.join(", ")}.`, { tools: available });
}

export async function createFrikit(options: FrikitOptions = {}) {
  const files = await Files.open(options);
  const pdf = new PdfEngine(join(here, "pdf-worker.js"));
  const work: ToolSpec[] = [...documentTools, readInvoiceXml, compressPdfTool(pdf), ...calendarTools, ...moneyTools, ...laborTools];
  const runsHere = (id: string) => work.filter((spec) => spec.tool === id).map((spec) => spec.name);
  const specs = [...work, findToolsTool(runsHere)];
  const byName = new Map(specs.map((spec) => [spec.name, spec]));
  let closed = false;

  async function run(name: string, input: Record<string, unknown> = {}, runOptions: RunOptions = {}) {
    if (closed) throw new FrikitError("unavailable", "This frikit instance is closed.");
    const spec = byName.get(name);
    if (!spec) throw await missingTool(name, [...byName.keys()], runsHere(name));
    if (!isRecord(input)) throw new FrikitError("invalid_input", "Send the input as an object.");
    const timeoutMs = Math.min(runOptions.timeoutMs ?? Infinity, options.timeoutMs ?? Infinity, spec.limits.timeoutMs);
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new FrikitError("timeout", `${name} took longer than ${timeoutMs / 1000} s and was stopped.`, { timeoutMs })),
      timeoutMs,
    );
    const outer = runOptions.signal;
    const cancel = () => controller.abort(new FrikitError("cancelled", `${name} was cancelled.`));
    if (outer?.aborted) cancel();
    else outer?.addEventListener("abort", cancel, { once: true });
    let last = 0;
    const progress: Progress = (value, message) => {
      if (controller.signal.aborted || value <= last) return;
      last = Math.min(1, value);
      runOptions.onProgress?.(last, message);
    };
    try {
      return await Promise.race([spec.run(input, { signal: controller.signal, progress, files }), abortedWith(controller.signal)]);
    } catch (error) {
      throw asFrikitError(controller.signal.aborted ? controller.signal.reason : error);
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener("abort", cancel);
    }
  }

  return {
    version,
    tools: (): ToolInfo[] => specs.map(infoOf),
    run,
    artifact: (id: string) => files.artifact(id),
    artifacts: () => files.artifacts(),
    files,
    async close() {
      if (closed) return;
      closed = true;
      pdf.close();
      await files.close();
    },
  };
}

export { type Artifact, type ErrorCode, errorCodes, FrikitError, type ToolInfo } from "./contract";
