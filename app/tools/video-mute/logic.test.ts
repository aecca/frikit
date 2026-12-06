import { describe, expect, it } from "vitest";
import type { MediaInfo } from "~/lib/media/types";
import { mutePlan } from "./logic";

const video = { codec: "avc", width: 1280, height: 720, rotation: 0, frameRate: 30, bitrate: 2_000_000, hdr: false, canDecode: true };
const audio = { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 128_000, canDecode: true };

function info(patch: Partial<MediaInfo> = {}): MediaInfo {
  return { format: "MP4", container: "mp4", duration: 20, size: 5_000_000, video, audio, ...patch };
}

describe("mutePlan", () => {
  it("copies the video into the same container without the audio", () => {
    expect(mutePlan(info(), "fiesta.mp4", "-sin-audio")).toEqual({
      recipe: { container: "mp4", audio: false, copyOnly: true },
      name: "fiesta-sin-audio.mp4",
    });
  });

  it("keeps MOV, WebM and MKV", () => {
    expect(mutePlan(info({ container: "mov" }), "clip.MOV", "-sem-audio")).toMatchObject({ name: "clip-sem-audio.mov" });
    expect(mutePlan(info({ container: "webm" }), "screen.webm", "-no-audio")).toMatchObject({ recipe: { container: "webm" } });
    expect(mutePlan(info({ container: "mkv" }), "movie.mkv", "-no-audio")).toMatchObject({ name: "movie-no-audio.mkv" });
  });

  it("writes MP4 for other containers", () => {
    expect(mutePlan(info({ container: null, format: "MPEG-TS" }), "camara.mts", "-sin-audio")).toMatchObject({
      recipe: { container: "mp4" },
      name: "camara-sin-audio.mp4",
    });
  });

  it("keeps names with dots and without extension", () => {
    expect(mutePlan(info(), "v1.2 final.mp4", "-no-audio")).toMatchObject({ name: "v1.2 final-no-audio.mp4" });
    expect(mutePlan(info(), "video", "-no-audio")).toMatchObject({ name: "video-no-audio.mp4" });
  });

  it("says when there is nothing to remove", () => {
    expect(mutePlan(info({ audio: null }), "silent.mp4", "-no-audio")).toEqual({ silent: true });
  });

  it("needs a video", () => {
    expect(mutePlan(info({ video: null, container: "m4a" }), "song.m4a", "-no-audio")).toEqual({ problem: "no-video" });
  });
});
