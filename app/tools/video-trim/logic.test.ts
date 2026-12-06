import { describe, expect, it } from "vitest";
import type { MediaInfo } from "~/lib/media/types";
import { outputContainer, trimRecipe } from "./logic";

function video(container: MediaInfo["container"], bitrate: number | null = 2_000_000): MediaInfo {
  return {
    format: "test",
    container,
    duration: 20,
    size: 5_000_000,
    video: { codec: "avc", width: 1280, height: 720, rotation: 0, frameRate: 30, bitrate, hdr: false, canDecode: true },
    audio: { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 128000, canDecode: true },
  };
}

describe("trimming", () => {
  it("keeps the same format, or MP4 when that is not a video format", () => {
    expect(outputContainer("mov")).toBe("mov");
    expect(outputContainer("webm")).toBe("webm");
    expect(outputContainer("mkv")).toBe("mkv");
    expect(outputContainer(null)).toBe("mp4");
    expect(outputContainer("ogg")).toBe("mp4");
  });

  it("copies the video for MP4 and MOV, starting anywhere", () => {
    expect(trimRecipe(video("mp4"), [5.3, 12.1], true)).toEqual({ container: "mp4", video: {}, trim: { start: 5.3, end: 12.1 } });
    expect(trimRecipe(video("mov"), [0, 4], false)).toEqual({ container: "mov", video: {}, audio: false, trim: { start: 0, end: 4 } });
  });

  it("gives WebM and MKV a bitrate close to the original when they must be re-encoded", () => {
    expect(trimRecipe(video("webm", 836_000), [2, 5], true).video).toEqual({ bitrate: 836_000 });
    expect(trimRecipe(video("mkv", 90_000), [2, 5], true).video).toEqual({ bitrate: 300_000 });
    expect(trimRecipe(video("webm", null), [2, 5], true).video).toEqual({ quality: "high" });
    expect(trimRecipe(video("webm"), [0, 5], true).video).toEqual({});
  });
});
