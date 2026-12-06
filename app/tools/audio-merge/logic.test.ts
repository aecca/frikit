import { describe, expect, it } from "vitest";
import type { AudioInfo, Container } from "~/lib/media/types";
import { audioMergePlan, mergedLength, type Track } from "./logic";

function track({
  container = "m4a",
  duration = 14.28,
  audio = {},
  signature = "mp4a.40.2|44100|1|1208",
}: {
  container?: Container;
  duration?: number;
  audio?: Partial<AudioInfo> | null;
  signature?: string | null;
} = {}): Track {
  return {
    info: {
      format: "MP4",
      container,
      duration,
      size: 95_000,
      video: null,
      audio: audio && { codec: "aac", sampleRate: 44100, channels: 1, bitrate: 53_000, canDecode: true, ...audio },
    },
    signature: { video: null, audio: signature },
  };
}

const wav = (signature = "pcm-s16|44100|1|") =>
  track({ container: "wav", audio: { codec: "pcm-s16", bitrate: null }, signature });

describe("mergedLength", () => {
  it("adds the pauses between tracks only", () => {
    expect(mergedLength([track({ duration: 10 }), track({ duration: 5 }), track({ duration: 2 })], 1)).toBe(19);
    expect(mergedLength([track({ duration: 10 })], 2)).toBe(10);
    expect(mergedLength([], 1)).toBe(0);
  });
});

describe("audioMergePlan", () => {
  it("copies matching M4A files without re-encoding", () => {
    expect(audioMergePlan([track(), track()], "m4a", 0, true)).toEqual({
      copy: true,
      recipe: { container: "m4a", audio: "copy" },
      blocked: [],
    });
  });

  it("copies matching WAV and MP3 files", () => {
    expect(audioMergePlan([wav(), wav()], "wav", 0, false).copy).toBe(true);
    const mp3 = track({ container: "mp3", audio: { codec: "mp3" }, signature: "mp3|44100|2|" });
    expect(audioMergePlan([mp3, mp3], "mp3", 0, false).copy).toBe(true);
  });

  it("re-encodes when there is a pause", () => {
    expect(audioMergePlan([track(), track()], "m4a", 1, true)).toEqual({
      copy: false,
      recipe: { container: "m4a", audio: { codec: "aac", bitrate: 96_000 }, gap: 1 },
      blocked: [],
    });
  });

  it("re-encodes when the files differ or the format changes", () => {
    expect(audioMergePlan([track(), wav()], "m4a", 0, true).copy).toBe(false);
    expect(audioMergePlan([track(), track()], "mp3", 0, true).recipe).toEqual({
      container: "mp3",
      audio: { codec: "mp3", bitrate: 96_000 },
    });
    expect(audioMergePlan([wav(), wav("pcm-s16|48000|2|")], "wav", 0, true).recipe).toEqual({
      container: "wav",
      audio: { codec: "pcm-s16" },
    });
  });

  it("halves the bitrate when every file is mono", () => {
    const stereo = track({ audio: { channels: 2 }, signature: "mp4a.40.2|48000|2|1190" });
    expect(audioMergePlan([track(), stereo], "mp3", 0, true).recipe.audio).toEqual({ codec: "mp3", bitrate: 192_000 });
    expect(audioMergePlan([track(), stereo], "m4a", 1, true).recipe.audio).toEqual({ codec: "aac", bitrate: 192_000 });
    expect(audioMergePlan([track(), track()], "m4a", 1, true).recipe.audio).toEqual({ codec: "aac", bitrate: 96_000 });
  });

  it("points at files it cannot use", () => {
    const silent = track({ audio: null, signature: null });
    const odd = track({ audio: { codec: "ac3", canDecode: false }, signature: "ac-3|48000|6|" });
    expect(audioMergePlan([track(), silent, odd], "mp3", 0, true).blocked).toEqual([
      { index: 1, problem: "no-audio" },
      { index: 2, problem: "audio-codec" },
    ]);
  });

  it("needs a browser that can decode audio to re-encode", () => {
    expect(audioMergePlan([track(), wav()], "wav", 0, false).blocked).toEqual([
      { index: 0, problem: "browser" },
      { index: 1, problem: "browser" },
    ]);
  });

  it("handles an empty list", () => {
    expect(audioMergePlan([], "mp3", 0, true)).toEqual({
      copy: false,
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 96_000 } },
      blocked: [],
    });
  });
});
