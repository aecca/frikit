import type { AudioRecipe, MediaInfo, MediaProblem, Recipe } from "./types";

export type Target = "mp3" | "m4a" | "wav";
type Level = "normal" | "high" | "max";
export type Settings = { target: Target; level: Level };

export const targets: Target[] = ["mp3", "m4a", "wav"];
export const levels: Level[] = ["normal", "high", "max"];

export const bitrates: Record<Exclude<Target, "wav">, Record<Level, number>> = {
  mp3: { normal: 128_000, high: 192_000, max: 320_000 },
  m4a: { normal: 128_000, high: 192_000, max: 256_000 },
};

const codecs = { mp3: "mp3", m4a: "aac" } as const;
const tolerance = 1.25;

export type Plan =
  | { action: "keep" }
  | { action: "copy" | "encode"; recipe: Recipe }
  | { action: "fail"; problem: MediaProblem };

export function settingsKey({ target, level }: Settings) {
  return target === "wav" ? target : `${target}:${level}`;
}

export function bitrateOf({ target, level }: Settings, channels = 2) {
  if (target === "wav") return null;
  return channels === 1 ? bitrates[target][level] / 2 : bitrates[target][level];
}

export function id3Size(head: Uint8Array) {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
  const size = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f);
  return 10 + size + (head[5] & 0x10 ? 10 : 0);
}

export function sourceBitrate(info: MediaInfo, tagSize = 0) {
  if (!info.audio) return null;
  if (info.audio.bitrate) return info.audio.bitrate;
  if (info.video || info.duration <= 0) return null;
  return (Math.max(0, info.size - tagSize) * 8) / info.duration;
}

export function planConversion(info: MediaInfo, settings: Settings, tagSize = 0): Plan {
  const audio = info.audio;
  if (!audio) return { action: "fail", problem: "no-audio" };
  const { target } = settings;
  if (target === "wav") {
    if (info.container === "wav" && audio.codec?.startsWith("pcm-")) return { action: "keep" };
    return { action: "encode", recipe: { container: "wav", audio: { codec: "pcm-s16" } } };
  }
  const codec = codecs[target];
  const bitrate = bitrateOf(settings, audio.channels) ?? bitrates[target][settings.level];
  const current = sourceBitrate(info, tagSize);
  if (audio.codec === codec && current !== null && current <= bitrate * tolerance) {
    const sameFile = info.container === target && (target === "mp3" || info.format === "MP4");
    return sameFile ? { action: "keep" } : { action: "copy", recipe: { container: target, audio: { codec } } };
  }
  const recipe: AudioRecipe = { codec, bitrate };
  if (codec === "aac" && audio.sampleRate < 44100) recipe.sampleRate = 44100;
  return { action: "encode", recipe: { container: target, audio: recipe } };
}
