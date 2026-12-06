import type { AudioInfo, AudioRecipe, MediaInfo, MediaProblem, Recipe, VideoMedia, VideoRecipe } from "~/lib/media/types";
import { audioBitrate, encoderFrameRate, equivalentBitrate } from "~/lib/media/video-bitrate";

export type Target = "mp4" | "webm";
export type VideoStep = "copy" | "encode" | "keep";
type ConvertPlan = { recipe: Recipe; video: VideoStep } | { problem: MediaProblem };

export const targets: readonly Target[] = ["mp4", "webm"];

const encodeAs = { mp4: "avc", webm: "vp9" } as const;
const copyVideo: Record<Target, readonly string[]> = { mp4: ["avc"], webm: ["vp8", "vp9", "av1"] };
const copyAudio: Record<Target, readonly string[]> = { mp4: ["aac"], webm: ["opus", "vorbis"] };
function audioRecipe(audio: AudioInfo, target: Target): AudioRecipe {
  if (copyAudio[target].includes(audio.codec ?? "") || (!audio.canDecode && target === "mp4")) return {};
  const stereo = audio.channels !== 1;
  if (target === "mp4") return { codec: "aac", bitrate: audioBitrate("aac", stereo) };
  return { codec: "opus", bitrate: audioBitrate("opus", stereo), channels: Math.min(2, audio.channels) };
}

function videoRecipe(info: VideoMedia, target: Target, canEncode: boolean): { recipe: VideoRecipe; step: VideoStep } | MediaProblem {
  const { codec, rotation, canDecode } = info.video;
  if (copyVideo[target].includes(codec ?? "") && (target === "mp4" || rotation === 0)) return { recipe: {}, step: "copy" };
  if (canDecode && canEncode) {
    const as = encodeAs[target];
    return { recipe: { codec: as, bitrate: equivalentBitrate(info, as), frameRate: encoderFrameRate(info.video.frameRate) }, step: "encode" };
  }
  if (target === "mp4" && codec === "hevc") return { recipe: {}, step: "keep" };
  return canEncode ? "video-codec" : "browser";
}

export function convertPlan(info: MediaInfo, target: Target, canEncode: boolean): ConvertPlan {
  if (!info.video) return { problem: "no-video" };
  const video = videoRecipe({ ...info, video: info.video }, target, canEncode);
  if (typeof video === "string") return { problem: video };
  return {
    recipe: { container: target, video: video.recipe, audio: info.audio ? audioRecipe(info.audio, target) : false },
    video: video.step,
  };
}
