import { extensionOf } from "~/lib/files";
import type { Span } from "~/lib/media/timeline";
import { type AudioRecipe, type Container, extensionLabel, type MediaInfo, type Recipe } from "~/lib/media/types";

export type Output = "same" | "mp3" | "m4a" | "ringtone";
export type Fades = { start: boolean; end: boolean };
export type Plan = { kind: "frames"; extension: string } | { kind: "convert"; recipe: Recipe; extension: string; copy: boolean };

type LossyCodec = "mp3" | "aac" | "opus";

export const ringtoneLength = 40;
const ringtoneMargin = 0.05;
const fadeSeconds = 2;

const ownExtensions: Partial<Record<Container, string[]>> = {
  mp3: ["mp3"],
  m4a: ["m4a", "m4b", "m4r", "mp4"],
  wav: ["wav", "wave"],
  ogg: ["ogg", "oga", "opus"],
  flac: ["flac"],
  aac: ["aac", "adts"],
  webm: ["webm", "weba"],
  mkv: ["mkv", "mka"],
};

const targetExtensions: Record<Container, string> = {
  mp4: "m4a",
  mov: "m4a",
  webm: "webm",
  mkv: "mka",
  mp3: "mp3",
  m4a: "m4a",
  wav: "wav",
  ogg: "ogg",
  flac: "flac",
  aac: "aac",
};

const ladders: Record<LossyCodec, number[]> = {
  mp3: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  aac: [32, 48, 64, 96, 128, 160, 192, 256],
  opus: [16, 24, 32, 48, 64, 96, 128, 160],
};

const bitrateLimits: Record<LossyCodec, { mono: [number, number]; stereo: [number, number] }> = {
  mp3: { mono: [48, 128], stereo: [96, 192] },
  aac: { mono: [48, 96], stereo: [64, 160] },
  opus: { mono: [24, 64], stereo: [48, 128] },
};

function sameContainer(info: MediaInfo): Container | null {
  switch (info.container) {
    case null:
      return null;
    case "mp4":
    case "mov":
      return "m4a";
    case "flac":
      return "wav";
    default:
      return info.container;
  }
}

function sameExtension(info: MediaInfo, fileName: string) {
  const container = sameContainer(info);
  if (!container) return null;
  const extension = extensionOf(fileName);
  return container === info.container && ownExtensions[container]?.includes(extension)
    ? extension
    : targetExtensions[container];
}

export function sourceLabel(info: MediaInfo, fileName: string) {
  const extension = extensionOf(fileName);
  if (!info.container || ownExtensions[info.container]?.includes(extension)) return extensionLabel(extension);
  return extensionLabel(info.container);
}

export function sameLabel(info: MediaInfo, fileName: string) {
  return extensionLabel(sameExtension(info, fileName) ?? "");
}

function framesCopyable(info: MediaInfo) {
  return info.container === "mp3" && info.audio?.codec === "mp3";
}

function copyableWithoutDecoding(info: MediaInfo) {
  const codec = info.audio?.codec ?? "";
  if (framesCopyable(info)) return true;
  if (codec === "aac") return ["m4a", "mp4", "mov", "aac"].includes(info.container ?? "");
  return codec.startsWith("pcm-") && info.container === "wav";
}

export function outputsFor(info: MediaInfo, fileName: string, decodable: boolean): Output[] {
  const same = sameContainer(info);
  if (!same || !info.audio) return [];
  const ringtone = sameExtension(info, fileName) !== "m4r";
  if (!decodable) {
    const outputs: Output[] = copyableWithoutDecoding(info) ? ["same"] : [];
    if (info.audio.codec === "aac") {
      if (same !== "m4a") outputs.push("m4a");
      if (ringtone) outputs.push("ringtone");
    }
    return outputs;
  }
  const outputs: Output[] = ["same"];
  if (same !== "mp3") outputs.push("mp3");
  if (same !== "m4a") outputs.push("m4a");
  if (ringtone) outputs.push("ringtone");
  return outputs;
}

export function fadeLength(span: Span) {
  return Math.min(fadeSeconds, (span[1] - span[0]) / 4);
}

function isLossless(codec: string | null) {
  return codec === "flac" || codec === "alac" || Boolean(codec?.startsWith("pcm-"));
}

export function targetBitrate(codec: LossyCodec, info: MediaInfo) {
  const channels = info.audio?.channels ?? 2;
  const [low, high] = bitrateLimits[codec][channels > 1 ? "stereo" : "mono"];
  const estimate = isLossless(info.audio?.codec ?? null)
    ? Infinity
    : (info.audio?.bitrate ?? (info.size * 8) / Math.max(info.duration, 0.001)) / 1000;
  const wanted = Math.min(high, Math.max(low, estimate));
  return 1000 * (ladders[codec].find((value) => value >= wanted - 0.5) ?? high);
}

function sameCodec(codec: string | null): LossyCodec | undefined {
  if (codec === "vorbis") return "opus";
  return codec === "mp3" || codec === "aac" || codec === "opus" ? codec : undefined;
}

function alwaysEncoded(info: MediaInfo) {
  const codec = info.audio?.codec ?? null;
  return codec === "opus" || codec === "vorbis" || info.container === "flac";
}

export function planFor(
  output: Output,
  info: MediaInfo,
  fileName: string,
  span: Span,
  fades: Fades,
  { frames = true }: { frames?: boolean } = {},
): Plan | null {
  const source = info.audio?.codec ?? null;
  const length = fadeLength(span);
  const fadeIn = fades.start ? length : 0;
  const fadeOut = fades.end ? length : 0;
  const faded = fadeIn > 0 || fadeOut > 0;

  if (output === "same") {
    const container = sameContainer(info);
    const extension = sameExtension(info, fileName);
    if (!container || !extension) return null;
    if (!faded && frames && framesCopyable(info)) return { kind: "frames", extension };
    const codec = sameCodec(source);
    const exact = info.container === "wav";
    const copy = !faded && !exact && !alwaysEncoded(info) && !framesCopyable(info);
    const audio: AudioRecipe = copy ? {} : { codec, bitrate: codec && targetBitrate(codec, info), fadeIn, fadeOut };
    const recipe: Recipe = { container, video: false, audio, trim: { start: span[0], end: span[1] } };
    return { kind: "convert", recipe: exact ? { ...recipe, exact } : recipe, extension, copy };
  }

  const codec: LossyCodec = output === "mp3" ? "mp3" : "aac";
  const copy = !faded && source === codec;
  const audio: AudioRecipe = copy ? { codec } : { codec, bitrate: targetBitrate(codec, info), fadeIn, fadeOut };
  const end = output === "ringtone" ? Math.min(span[1], span[0] + ringtoneLength - ringtoneMargin) : span[1];
  return {
    kind: "convert",
    recipe: { container: output === "mp3" ? "mp3" : "m4a", video: false, audio, trim: { start: span[0], end } },
    extension: output === "ringtone" ? "m4r" : output,
    copy,
  };
}

export function largeStepFor(duration: number) {
  if (duration > 600) return 10;
  if (duration > 60) return 5;
  return 1;
}

export function barPeaks(peaks: Float32Array, count: number) {
  const bars = new Float32Array(Math.max(0, count));
  if (peaks.length === 0) return bars;
  const ratio = peaks.length / count;
  for (let bar = 0; bar < count; bar += 1) {
    const from = Math.min(peaks.length - 1, Math.floor(bar * ratio));
    const to = Math.max(from + 1, Math.floor((bar + 1) * ratio));
    let peak = 0;
    for (let index = from; index < to && index < peaks.length; index += 1) {
      if (peaks[index] > peak) peak = peaks[index];
    }
    bars[bar] = Math.min(1, peak);
  }
  return bars;
}

export function peakScale(peaks: Float32Array) {
  let loudest = 0;
  for (const peak of peaks) if (peak > loudest) loudest = peak;
  return 1 / Math.max(0.25, Math.min(1, loudest));
}
