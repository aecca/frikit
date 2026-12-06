import { clamp } from "~/lib/math";
import type { MediaInfo, Recipe } from "~/lib/media/types";
import { motionRate } from "~/lib/media/video-bitrate";

type Support = "ok" | "phone" | "browser";
export type DisplayProblem = "cancelled" | "system" | "failed";

export const screenTypes = [
  "video/webm;codecs=h264,opus",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

export function captureSupport({ display, recorder, touch }: { display: boolean; recorder: boolean; touch: boolean }): Support {
  if (display && recorder) return "ok";
  return touch ? "phone" : "browser";
}

export function displayProblem(error: unknown): DisplayProblem {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  if (name === "NotAllowedError") return /system/i.test(message) ? "system" : "cancelled";
  if (name === "AbortError") return "cancelled";
  return "failed";
}

export function screenBitrate(width: number, height: number, frameRate: number | null) {
  const pixels = Math.max(1, width) * Math.max(1, height) * motionRate(frameRate);
  return Math.round(clamp(0.06 * pixels, 1_000_000, 8_000_000));
}

export function screenRecipe(info: MediaInfo): Recipe {
  const video = info.video;
  const keepVideo = !video || video.codec === "avc";
  return {
    container: "mp4",
    video: keepVideo ? {} : { codec: "avc", bitrate: screenBitrate(video.width, video.height, video.frameRate) },
    audio: info.audio ? (info.audio.codec === "aac" ? {} : { codec: "aac", bitrate: 128_000 }) : false,
  };
}
