import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { parentPort } from "node:worker_threads";

type Job = { id: number; type: "compress"; path: string; level: "recommended" | "strong" };

const port = parentPort;
if (!port) throw new Error("pdf-worker only runs as a worker thread.");

for (const method of ["log", "info", "debug", "warn"] as const) console[method] = console.error;

const packages = createRequire(import.meta.url);

async function codecs() {
  const [jpeg, resize, jpegWasm, resizeWasm] = await Promise.all([
    import("@jsquash/jpeg/encode"),
    import("@jsquash/resize"),
    readFile(packages.resolve("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm")),
    readFile(packages.resolve("@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm")),
  ]);
  await jpeg.init((await WebAssembly.compile(jpegWasm)) as never);
  await resize.initResize(resizeWasm);
}

const engine = Promise.all([import("mupdf"), import("~/lib/mupdf/compress"), import("~/lib/mupdf/document"), codecs()]).then(
  ([mupdf, compress, document]) => {
    mupdf.setLog(() => {});
    return { compressPdf: compress.compressPdf, faultOf: document.faultOf };
  },
);

engine.then(
  () => port.postMessage({ type: "ready" }),
  (error: unknown) => port.postMessage({ type: "unavailable", message: error instanceof Error ? error.message : String(error) }),
);

port.on("message", async (job: Job) => {
  const loaded = await engine.catch(() => undefined);
  if (!loaded) return;
  try {
    const data = await readFile(job.path);
    const output = await loaded.compressPdf(data, job.level, (value) => port.postMessage({ type: "progress", id: job.id, value }));
    port.postMessage({ type: "done", id: job.id, result: output }, output ? [output.buffer as ArrayBuffer] : []);
  } catch (error) {
    port.postMessage({
      type: "error",
      id: job.id,
      fault: loaded.faultOf(error),
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
