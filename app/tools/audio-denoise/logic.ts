import { baseName, extensionOf } from "~/lib/files";
import { sourceRate, speechRate } from "~/lib/media/resample";
import type { Recipe } from "~/lib/media/types";

export type Target = "m4a" | "mp3" | "wav";

export const frameSize = 256;
export const latency = 256;
const outputBitrate = 48000;

export function targetOf(name: string): Target {
  const extension = extensionOf(name);
  return extension === "mp3" || extension === "wav" ? extension : "m4a";
}

export function outputRate(target: Target) {
  return target === "m4a" ? sourceRate : speechRate;
}

export function outputRecipe(target: Target): Recipe {
  const audio = { channels: 1, sampleRate: outputRate(target) };
  switch (target) {
    case "mp3":
      return { container: "mp3", audio: { ...audio, codec: "mp3", bitrate: outputBitrate } };
    case "wav":
      return { container: "wav", audio: { ...audio, codec: "pcm-s16" } };
    case "m4a":
      return { container: "m4a", audio: { ...audio, codec: "aac", bitrate: outputBitrate } };
  }
}

export function denoisedName(name: string, target: Target, suffix: string) {
  return `${baseName(name)}-${suffix}.${target}`;
}

export function placeOutput(position: number, length: number, total: number) {
  const start = position - latency;
  const from = Math.max(0, -start);
  const to = Math.min(length, total - start);
  return { from, to: Math.max(from, to), at: Math.max(0, start) };
}

export function stageProgress(stage: "read" | "clean" | "save", value: number) {
  const spans = { read: [0, 0.15], clean: [0.15, 0.85], save: [0.85, 1] } as const;
  const [start, end] = spans[stage];
  return start + (end - start) * Math.min(1, Math.max(0, value));
}
