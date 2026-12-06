import type { EngineReply, EngineRequest } from "./types";

type Scope = {
  onmessage: ((event: MessageEvent<EngineRequest>) => void) | null;
  postMessage(message: EngineReply, transfer?: Transferable[]): void;
};

const scope = globalThis as unknown as Scope;
const engine = import("./jobs");
const reply = (message: EngineReply, transfer: Transferable[] = []) => scope.postMessage(message, transfer);
let queue = Promise.resolve();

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
