import type { Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { type AudioInfo, type AudioRecipe, evenSize, type Recipe, type VideoMedia } from "~/lib/media/types";
import { encoderFrameRate, motionRate, sourceBitrates } from "~/lib/media/video-bitrate";

export type Preset = "small" | "balanced" | "high";
export type Resolution = "original" | number;
export type Left = { value: number; unit: "s" | "min" };

export const presetIds: readonly Preset[] = ["small", "balanced", "high"];

const presets: Record<Preset, { bitsPerPixel: number; floor: number; cap: number; audio: number }> = {
  small: { bitsPerPixel: 0.04, floor: 300_000, cap: 4_000_000, audio: 96_000 },
  balanced: { bitsPerPixel: 0.065, floor: 500_000, cap: 8_000_000, audio: 128_000 },
  high: { bitsPerPixel: 0.1, floor: 800_000, cap: 14_000_000, audio: 128_000 },
};

const shortSides = [1080, 720, 480, 360];
const containerOverhead = 1.01;

function ceilEven(value: number) {
  return Math.ceil(value / 2) * 2;
}

export function resolutionChoices(source: Size) {
  const short = Math.min(source.width, source.height);
  return shortSides.filter((side) => side <= short * 0.85);
}

export function defaultResolution(source: Size): Resolution {
  return Math.min(source.width, source.height) > 1080 * 1.15 ? 1080 : "original";
}

export function scaledSize(source: Size, resolution: Resolution): { size: Size; recipe: { width?: number; height?: number } } {
  const aspect = source.width / source.height;
  const byWidth = (width: number) => ({ size: { width, height: ceilEven(Math.round(width / aspect)) }, recipe: { width } });
  const byHeight = (height: number) => ({ size: { width: ceilEven(Math.round(height * aspect)), height }, recipe: { height } });
  if (resolution === "original") {
    if (source.width % 2 === 0 && source.height % 2 === 0) return { size: { width: source.width, height: source.height }, recipe: {} };
    return byWidth(evenSize(source.width));
  }
  const short = evenSize(resolution);
  return source.width >= source.height ? byHeight(short) : byWidth(short);
}

export function estimateBytes(videoBitrate: number, audioBitrate: number, duration: number) {
  return Math.round((((videoBitrate + audioBitrate) * Math.max(0, duration)) / 8) * containerOverhead);
}

function audioPlan(audio: AudioInfo | null, preset: Preset): { recipe: AudioRecipe | false; bitrate: number; copy: boolean } {
  if (!audio) return { recipe: false, bitrate: 0, copy: false };
  const wanted = audio.channels === 1 ? 96_000 : presets[preset].audio;
  const known = audio.bitrate && audio.bitrate > 0 ? audio.bitrate : null;
  if (audio.codec === "aac" && (known === null || known <= wanted * 1.25)) {
    return { recipe: {}, bitrate: known ?? wanted, copy: true };
  }
  return { recipe: { codec: "aac", bitrate: wanted }, bitrate: wanted, copy: false };
}

export function compressPlan(info: VideoMedia, preset: Preset, resolution: Resolution) {
  const { bitsPerPixel, floor, cap } = presets[preset];
  const { size, recipe: dimensions } = scaledSize(info.video, resolution);
  const wanted = bitsPerPixel * size.width * size.height * motionRate(info.video.frameRate);
  const ceiling = sourceBitrates(info).video;
  const videoBitrate = Math.round(Math.min(clamp(wanted, floor, cap), ceiling > 0 ? ceiling : Infinity));
  const audio = audioPlan(info.audio, preset);
  const recipe: Recipe = {
    container: "mp4",
    video: { codec: "avc", bitrate: videoBitrate, frameRate: encoderFrameRate(info.video.frameRate), ...dimensions },
    audio: audio.recipe,
  };
  const bytes = estimateBytes(videoBitrate, audio.bitrate, info.duration);
  return { recipe, size, videoBitrate, audioBitrate: audio.bitrate, copyAudio: audio.copy, bytes, worthIt: bytes < info.size * 0.9 };
}

export function initialChoice(info: VideoMedia): { preset: Preset; resolution: Resolution } {
  const resolution = defaultResolution(info.video);
  const preset = compressPlan(info, "balanced", resolution).worthIt || !compressPlan(info, "small", resolution).worthIt ? "balanced" : "small";
  return { preset, resolution };
}

export function savedShare(before: number, after: number) {
  return before > 0 ? Math.max(0, 1 - after / before) : 0;
}

export function secondsLeft(elapsed: number, progress: number | null) {
  if (progress === null || progress < 0.05 || progress >= 1 || elapsed < 2) return null;
  return (elapsed * (1 - progress)) / progress;
}

export function roundedLeft(seconds: number): Left {
  if (seconds < 55) return { value: Math.max(5, Math.ceil(seconds / 5) * 5), unit: "s" };
  return { value: Math.max(1, Math.round(seconds / 60)), unit: "min" };
}
