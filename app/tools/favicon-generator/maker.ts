import type { Size } from "~/lib/geometry";
import { fitLongest, svgSize } from "./logic";

export type MakeProblem = "unreadable" | "failed";

export type MakerRequest =
  | { id: number; type: "load"; source: Blob | ImageData }
  | { id: number; type: "render"; size: number; padding: number; background: string | null };

export type MakerReply =
  | { id: number; type: "loaded"; size: Size }
  | { id: number; type: "rendered"; png: ArrayBuffer }
  | { id: number; type: "error"; problem: MakeProblem };

export class MakeError extends Error {
  constructor(readonly problem: MakeProblem) {
    super(problem);
    this.name = "MakeError";
  }
}

type Pending = { resolve: (reply: MakerReply) => void; reject: (reason: unknown) => void };

type Message = { type: "load"; source: Blob | ImageData } | { type: "render"; size: number; padding: number; background: string | null };

export type Maker = {
  load(source: Blob | ImageData): Promise<Size>;
  render(size: number, padding: number, background: string | null): Promise<Uint8Array<ArrayBuffer>>;
  close(): void;
};

export function createMaker(): Maker {
  const pending = new Map<number, Pending>();
  let worker: Worker | undefined;
  let lastId = 0;

  function failAll() {
    for (const { reject } of pending.values()) reject(new MakeError("failed"));
    pending.clear();
  }

  function start() {
    const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "favicon" });
    started.onmessage = (event: MessageEvent<MakerReply>) => {
      const reply = event.data;
      const job = pending.get(reply.id);
      if (!job) return;
      pending.delete(reply.id);
      if (reply.type === "error") job.reject(new MakeError(reply.problem));
      else job.resolve(reply);
    };
    started.onerror = (event) => {
      event.preventDefault();
      started.terminate();
      if (worker === started) worker = undefined;
      failAll();
    };
    return started;
  }

  function send(message: Message) {
    return new Promise<MakerReply>((resolve, reject) => {
      lastId += 1;
      pending.set(lastId, { resolve, reject });
      worker ??= start();
      worker.postMessage({ id: lastId, ...message } satisfies MakerRequest);
    });
  }

  return {
    async load(source) {
      const reply = await send({ type: "load", source });
      if (reply.type !== "loaded") throw new MakeError("failed");
      return reply.size;
    },
    async render(size, padding, background) {
      const reply = await send({ type: "render", size, padding, background });
      if (reply.type !== "rendered") throw new MakeError("failed");
      return new Uint8Array(reply.png);
    },
    close() {
      worker?.terminate();
      worker = undefined;
      failAll();
    },
  };
}

export async function rasterizeSvg(text: string, longest: number) {
  const size = fitLongest(svgSize(text) ?? { width: 1, height: 1 }, longest);
  const canvas = document.createElement("canvas");
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  let pixels: ImageData;
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new MakeError("unreadable");
    });
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new MakeError("failed");
    context.drawImage(image, 0, 0, size.width, size.height);
    pixels = context.getImageData(0, 0, size.width, size.height);
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
  }
  return pixels;
}
