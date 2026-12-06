import type { PreTrainedModel, Tensor, WhisperProcessor } from "@huggingface/transformers";
import { decimate, filterReach, sourceRate, speechRate } from "~/lib/media/resample";
import { readWavLayout, toFloat, type WavLayout } from "~/lib/media/wav";
import { readTokens, type Segment, windowLength } from "./logic";

type Library = typeof import("@huggingface/transformers");
type Tokenizer = InstanceType<Library["WhisperTokenizer"]>;
type Config = {
  decoder_start_token_id: number;
  eos_token_id: number;
  no_timestamps_token_id: number;
  lang_to_id: Record<string, number>;
  task_to_id: Record<string, number>;
};
type Engine = { library: Library; model: PreTrainedModel; processor: WhisperProcessor; tokenizer: Tokenizer; config: Config };

export type Problem = "unreadable" | "failed";

export type Command =
  | {
      type: "load";
      glue: string;
      binary: Uint8Array<ArrayBuffer>;
      files: Record<string, Uint8Array<ArrayBuffer>>;
      threads: number;
    }
  | { type: "transcribe"; id: string; audio: Blob; from: number; language: string | null }
  | { type: "stop"; id: string };

export type Reply =
  | { type: "ready" }
  | { type: "broken" }
  | { type: "language"; id: string; language: string }
  | { type: "progress"; id: string; reached: number }
  | { type: "segments"; id: string; segments: Segment[]; reached: number }
  | { type: "finished"; id: string; reached: number; stopped: boolean }
  | { type: "failed"; id: string; problem: Problem };

const modelName = "whisper";
const shortestTail = 0.2;
const maxNewTokens = 444;

let engine: Engine | undefined;
const jobs = new Map<string, { interrupt: () => void }>();

function reply(message: Reply) {
  self.postMessage(message);
}

async function load(request: Extract<Command, { type: "load" }>) {
  const library = await import("@huggingface/transformers");
  const { env } = library;
  const files = new Map(Object.entries(request.files));
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = "/";
  env.useBrowserCache = false;
  env.useWasmCache = false;
  env.logLevel = library.LogLevel.ERROR;
  env.fetch = async (url: string | URL) => {
    const data = files.get(String(url).split(`/${modelName}/`).pop() ?? "");
    return data ? new Response(data) : new Response(null, { status: 404 });
  };
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error("The runtime is not available");
  wasm.wasmBinary = request.binary;
  wasm.wasmPaths = { mjs: request.glue };
  wasm.numThreads = request.threads;
  const [model, processor] = await Promise.all([
    library.WhisperForConditionalGeneration.from_pretrained(modelName, { dtype: "q8", device: "wasm" }),
    library.WhisperProcessor.from_pretrained(modelName),
  ]);
  files.clear();
  const tokenizer = processor.tokenizer;
  if (!(tokenizer instanceof library.WhisperTokenizer)) throw new Error("The tokenizer is missing");
  engine = { library, model, processor, tokenizer, config: model.generation_config as unknown as Config };
}

async function readWindow(audio: Blob, layout: WavLayout, from: number) {
  const first = Math.round(from * sourceRate);
  const count = Math.min(windowLength * sourceRate, layout.frames - first);
  const start = Math.max(0, first - filterReach);
  const end = Math.min(layout.frames, first + count + filterReach);
  const bytes = await audio.slice(layout.dataStart + start * 2, layout.dataStart + end * 2).arrayBuffer();
  return decimate(toFloat(new Int16Array(bytes)), first - start, count);
}

function dispose(value: unknown) {
  if (value && typeof value === "object" && "dispose" in value && typeof value.dispose === "function") value.dispose();
}

async function detect({ library, model, config }: Engine, features: Tensor) {
  const start = new library.Tensor("int64", BigInt64Array.from([BigInt(config.decoder_start_token_id)]), [1, 1]);
  const outputs = (await model({ input_features: features, decoder_input_ids: start })) as Record<string, unknown>;
  const logits = outputs.logits as Tensor;
  const data = logits.data as Float32Array;
  const offset = data.length - (logits.dims.at(-1) ?? data.length);
  let best = "en";
  let score = -Infinity;
  for (const [token, id] of Object.entries(config.lang_to_id)) {
    if (data[offset + id] > score) {
      score = data[offset + id];
      best = token.slice(2, -2);
    }
  }
  Object.values(outputs).forEach(dispose);
  return best;
}

async function transcribe(request: Extract<Command, { type: "transcribe" }>) {
  if (!engine) {
    reply({ type: "failed", id: request.id, problem: "failed" });
    return;
  }
  const current = engine;
  const { library, model, processor, tokenizer, config } = current;
  const stop = new library.InterruptableStoppingCriteria();
  jobs.set(request.id, stop);
  try {
    const layout = readWavLayout(new Uint8Array(await request.audio.slice(0, 65536).arrayBuffer()), request.audio.size);
    if (!layout || layout.sampleRate !== sourceRate || layout.channels !== 1) {
      reply({ type: "failed", id: request.id, problem: "unreadable" });
      return;
    }
    const total = layout.frames / sourceRate;
    const ids = { timestampBegin: config.no_timestamps_token_id + 1, eos: config.eos_token_id };
    let language = request.language;
    let seek = request.from;
    while (seek < total - shortestTail && !stop.interrupted) {
      const audio = await readWindow(request.audio, layout, seek);
      const length = audio.length / speechRate;
      const { input_features: features } = (await processor(audio)) as { input_features: Tensor };
      if (!language) {
        language = await detect(current, features);
        reply({ type: "language", id: request.id, language });
      }
      const prompt = [config.decoder_start_token_id, config.lang_to_id[`<|${language}|>`], config.task_to_id.transcribe];
      const offset = seek;
      const progress = (time: number) => reply({ type: "progress", id: request.id, reached: Math.min(total, offset + time) });
      const output = (await model.generate({
        inputs: features,
        decoder_input_ids: prompt,
        return_timestamps: true,
        max_new_tokens: maxNewTokens,
        stopping_criteria: [stop],
        streamer: new library.WhisperTextStreamer(tokenizer, {
          skip_prompt: true,
          callback_function: () => undefined,
          on_chunk_start: progress,
          on_chunk_end: progress,
        }),
      })) as Tensor;
      features.dispose();
      if (stop.interrupted) break;
      const generated = (output.tolist() as bigint[][])[0].map(Number).slice(prompt.length);
      dispose(output);
      const { pieces, advance } = readTokens(generated, ids, length);
      const segments = pieces
        .map((piece) => ({
          start: offset + piece.start,
          end: offset + piece.end,
          text: tokenizer.decode(piece.tokens, { skip_special_tokens: true }).trim(),
        }))
        .filter((segment) => segment.text.length > 0);
      seek = Math.min(total, seek + advance);
      reply({ type: "segments", id: request.id, segments, reached: seek });
    }
    reply({ type: "finished", id: request.id, reached: seek, stopped: stop.interrupted });
  } catch {
    reply({ type: "failed", id: request.id, problem: "failed" });
  } finally {
    jobs.delete(request.id);
  }
}

let queue = Promise.resolve();

self.addEventListener("message", (event: MessageEvent<Command>) => {
  const command = event.data;
  if (command.type === "stop") {
    jobs.get(command.id)?.interrupt();
    return;
  }
  queue = queue.then(async () => {
    if (command.type === "transcribe") {
      await transcribe(command);
      return;
    }
    try {
      await load(command);
      reply({ type: "ready" });
    } catch {
      reply({ type: "broken" });
    }
  });
});
