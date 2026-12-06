import { GtcrnProcessor, loadGtcrnModule } from "@sapphi-red/gtcrn-wasm";
import wasmUrl from "@sapphi-red/gtcrn-wasm/gtcrn.wasm?url";
import { mapLimit } from "~/lib/limit";
import { decimate, filterReach, interpolate, sourceRate, speechRate } from "~/lib/media/resample";
import { readWavLayout, toFloat, toInt16, wavFile } from "~/lib/media/wav";
import { frameSize, latency, placeOutput } from "./logic";

export type Request = { audio: Blob; rate: number };
export type Reply = { type: "progress"; value: number } | { type: "done"; audio: Blob } | { type: "failed" };

const chunk = sourceRate * 10;
const factor = sourceRate / speechRate;

function reply(message: Reply) {
  self.postMessage(message);
}

function upsample(samples: Int16Array<ArrayBuffer>) {
  const chunks: Int16Array<ArrayBuffer>[] = [];
  const reach = Math.ceil(filterReach / factor);
  const block = speechRate * 10;
  for (let first = 0; first < samples.length; first += block) {
    const count = Math.min(block, samples.length - first);
    const start = Math.max(0, first - reach);
    const end = Math.min(samples.length, first + count + reach);
    chunks.push(toInt16(interpolate(toFloat(samples.subarray(start, end)), first - start, count)));
  }
  return chunks;
}

async function clean(audio: Blob, rate: number) {
  const layout = readWavLayout(new Uint8Array(await audio.slice(0, 65536).arrayBuffer()), audio.size);
  if (!layout || layout.sampleRate !== sourceRate || layout.channels !== 1) throw new Error("Unexpected audio layout");
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error("The model could not be downloaded");
  const module = await loadGtcrnModule({ wasmBinary: await response.arrayBuffer() });
  const processor = new GtcrnProcessor(module);
  const total = Math.floor(layout.frames / factor);
  const output = new Int16Array(total);
  const frame = new Float32Array(frameSize);
  let filled = 0;
  let position = 0;

  function emit() {
    const cleaned = processor.process(frame);
    const { from, to, at } = placeOutput(position, cleaned.length, total);
    for (let index = from; index < to; index += 1) {
      const value = Math.max(-1, Math.min(1, cleaned[index]));
      output[at + index - from] = Math.round(value * 32767);
    }
    position += cleaned.length;
    filled = 0;
  }

  try {
    const starts = Array.from({ length: Math.ceil(layout.frames / chunk) }, (_, index) => index * chunk);
    await mapLimit(starts, 1, async (first) => {
      const count = Math.min(chunk, layout.frames - first);
      const start = Math.max(0, first - filterReach);
      const end = Math.min(layout.frames, first + count + filterReach);
      const bytes = await audio.slice(layout.dataStart + start * 2, layout.dataStart + end * 2).arrayBuffer();
      const samples = decimate(toFloat(new Int16Array(bytes)), first - start, count);
      for (const sample of samples) {
        frame[filled] = sample;
        filled += 1;
        if (filled === frameSize) emit();
      }
      reply({ type: "progress", value: (first + count) / layout.frames });
    });
    while (position - latency < total) {
      frame.fill(0, filled);
      emit();
    }
  } finally {
    processor.destroy();
  }
  return rate === sourceRate ? wavFile(upsample(output), sourceRate) : wavFile([output], speechRate);
}

self.addEventListener("message", async (event: MessageEvent<Request>) => {
  try {
    reply({ type: "done", audio: await clean(event.data.audio, event.data.rate) });
  } catch {
    reply({ type: "failed" });
  }
});
