import { clamp } from "~/lib/math";
import type { AudioInfo, MediaInfo, VideoMedia } from "./types";

const standardRates = [24000 / 1001, 24, 25, 30000 / 1001, 30, 48, 50, 60000 / 1001, 60, 90, 100, 120000 / 1001, 120, 240];
const efficiency: Record<string, number> = { avc: 1, hevc: 0.6, vp9: 0.6, av1: 0.45, vp8: 1.1 };

export function knownFrameRate(frameRate: number | null) {
  return frameRate && Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30;
}

export function encoderFrameRate(frameRate: number | null) {
  const measured = knownFrameRate(frameRate);
  const nearest = standardRates.reduce((best, rate) =>
    Math.abs(measured - rate) / rate < Math.abs(measured - best) / best ? rate : best,
  );
  if (Math.abs(measured - nearest) / nearest <= 0.02) return nearest;
  return Math.min(240, Math.ceil(measured / 30) * 30);
}

export function motionRate(frameRate: number | null) {
  const fps = knownFrameRate(frameRate);
  return fps <= 30 ? fps : 30 + (fps - 30) / 2;
}

function assumedAudioBitrate(audio: AudioInfo) {
  if (audio.bitrate && audio.bitrate > 0) return audio.bitrate;
  if (audio.codec?.startsWith("pcm-")) return audio.sampleRate * audio.channels * 16;
  if (audio.codec === "flac") return audio.sampleRate * audio.channels * 8;
  return audio.channels > 1 ? 128_000 : 64_000;
}

export function sourceBitrates(info: MediaInfo) {
  const total = info.duration > 0 ? (info.size * 8) / info.duration : 0;
  const audio = info.audio ? assumedAudioBitrate(info.audio) : 0;
  const measured = info.video?.bitrate;
  const video = !info.video ? 0 : measured && measured > 0 ? measured : Math.max(total - audio, total / 2);
  return { video, audio, total };
}

export function audioBitrate(codec: "aac" | "opus", stereo: boolean) {
  if (codec === "opus") return stereo ? 128_000 : 64_000;
  return stereo ? 160_000 : 96_000;
}

export function equivalentBitrate(info: VideoMedia, codec: "avc" | "vp9") {
  const { width, height, frameRate } = info.video;
  const pixels = width * height * motionRate(frameRate);
  const target = efficiency[codec];
  const factor = target / (efficiency[info.video.codec ?? ""] ?? 1);
  const floor = Math.max(300_000, 0.04 * pixels * target);
  const cap = Math.max(floor, 0.25 * pixels * target);
  return Math.round(clamp(sourceBitrates(info).video * factor, floor, cap));
}
