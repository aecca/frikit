import type { Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { sameSignature } from "~/lib/media/join";
import { type Container, evenSize, type JoinRecipe, type MediaProblem, type MediaSignature, type VideoMedia } from "~/lib/media/types";
import { audioBitrate, equivalentBitrate, knownFrameRate, motionRate } from "~/lib/media/video-bitrate";

export type Clip = { info: VideoMedia; signature: MediaSignature };
type Capable = { video: boolean; audio: boolean };
export type Blocked = { index: number; problem: MediaProblem };
type MergePlan = { mode: "copy" | "encode"; size: Size; recipe: JoinRecipe; blocked: Blocked[] };

const copyContainers: readonly Container[] = ["mp4", "mov", "webm", "mkv"];

export function clipSize(clip: Clip): Size {
  return { width: evenSize(clip.info.video.width), height: evenSize(clip.info.video.height) };
}

export function sizeKey(size: Size) {
  return `${size.width}x${size.height}`;
}

export function sizeChoices(clips: Clip[]) {
  const seen = new Map<string, Size>();
  for (const clip of clips) {
    const size = clipSize(clip);
    if (!seen.has(sizeKey(size))) seen.set(sizeKey(size), size);
  }
  return [...seen.values()];
}

export function totalDuration(clips: { info: { duration: number } }[]) {
  return clips.reduce((sum, clip) => sum + Math.max(0, clip.info.duration), 0);
}

export function mergeBitrate(clips: Clip[], size: Size) {
  const frameRate = Math.max(...clips.map((clip) => knownFrameRate(clip.info.video.frameRate)));
  const pixels = size.width * size.height * motionRate(frameRate);
  const floor = Math.max(500_000, 0.04 * pixels);
  const cap = Math.max(floor, 0.15 * pixels);
  const source = Math.max(
    ...clips.map((clip) => {
      const area = clip.info.video.width * clip.info.video.height;
      return area > 0 ? (equivalentBitrate(clip.info, "avc") * size.width * size.height) / area : 0;
    }),
  );
  return Math.round(clamp(source, floor, cap));
}

function audioStep(
  clips: Clip[],
  mode: MergePlan["mode"],
  container: Container,
  capable: Capable,
  blocked: Blocked[],
): JoinRecipe["audio"] {
  const present = clips.flatMap((clip, index) => (clip.info.audio ? [{ audio: clip.info.audio, index }] : []));
  if (present.length === 0) return false;
  const codec = container === "webm" ? "opus" : "aac";
  const same = present.length === clips.length && sameSignature(clips.map((clip) => clip.signature.audio));
  if (same && (mode === "copy" || present[0].audio.codec === codec)) return "copy";
  for (const { audio, index } of present) {
    if (!capable.audio) blocked.push({ index, problem: "browser" });
    else if (!audio.canDecode) blocked.push({ index, problem: "audio-codec" });
  }
  return { codec, bitrate: audioBitrate(codec, present.some(({ audio }) => audio.channels > 1)) };
}

export function mergePlan(clips: Clip[], chosen: Size | null, capable: Capable): MergePlan {
  const sizes = sizeChoices(clips);
  const size = sizes.find((option) => chosen && sizeKey(option) === sizeKey(chosen)) ?? sizes[0] ?? { width: 0, height: 0 };
  const first = clips[0]?.info.container;
  const copy =
    clips.length > 0 &&
    first !== null &&
    first !== undefined &&
    copyContainers.includes(first) &&
    sameSignature(clips.map((clip) => clip.signature.video));
  const blocked: Blocked[] = [];
  if (copy && first) {
    const audio = audioStep(clips, "copy", first, capable, blocked);
    return { mode: "copy", size, recipe: { container: first, video: "copy", audio }, blocked };
  }
  clips.forEach((clip, index) => {
    if (!capable.video) blocked.push({ index, problem: "browser" });
    else if (!clip.info.video.canDecode) blocked.push({ index, problem: "video-codec" });
  });
  const audio = audioStep(clips, "encode", "mp4", capable, blocked);
  const video = { codec: "avc" as const, width: size.width, height: size.height, bitrate: mergeBitrate(clips, size) };
  return { mode: "encode", size, recipe: { container: "mp4", video, audio }, blocked };
}
