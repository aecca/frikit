import type { EngineReply, EngineRequest } from "./types";

type Scope = {
  onmessage: ((event: MessageEvent<EngineRequest>) => void) | null;
  postMessage(message: EngineReply, transfer?: Transferable[]): void;
  fetch: typeof fetch;
};

const scope = globalThis as unknown as Scope;
const reply = (message: EngineReply, transfer: Transferable[] = []) => scope.postMessage(message, transfer);
const step = 1 << 17;
let queue = Promise.resolve();

function counted(response: Response) {
  const body = response.body;
  if (!response.ok || !body || !response.headers.get("content-type")?.includes("wasm")) return response;
  const total = response.headers.has("content-encoding") ? 0 : Number(response.headers.get("content-length")) || 0;
  let loaded = 0;
  let told = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      if (loaded - told >= step) {
        told = loaded;
        reply({ type: "loading", loaded, total });
      }
      controller.enqueue(chunk);
    },
    flush() {
      reply({ type: "starting" });
    },
  });
  return new Response(body.pipeThrough(counter), { status: response.status, statusText: response.statusText, headers: response.headers });
}

const download = scope.fetch.bind(globalThis);
scope.fetch = (input, init) => download(input, init).then(counted);
const engine = import("./jobs").finally(() => {
  scope.fetch = download;
});

engine.then(
  () => reply({ type: "ready" }),
  () => reply({ type: "failed" }),
);

async function run(request: EngineRequest) {
  const jobs = await engine.catch(() => null);
  if (!jobs) reply({ type: "error", id: request.id, fault: "failed" });
  else await jobs.handleJob(request, reply);
}

scope.onmessage = (event) => {
  queue = queue.then(() => run(event.data));
};
