import { type Algorithm, type Digests, hashBlob } from "./logic";

export type Command = { file: Blob; algorithms: Algorithm[] };

export type Reply = { type: "progress"; done: number } | { type: "done"; digests: Digests } | { type: "failed" };

function reply(message: Reply) {
  self.postMessage(message);
}

self.addEventListener("message", async (event: MessageEvent<Command>) => {
  try {
    const { file, algorithms } = event.data;
    reply({ type: "done", digests: await hashBlob(file, algorithms, (done) => reply({ type: "progress", done })) });
  } catch {
    reply({ type: "failed" });
  }
});
