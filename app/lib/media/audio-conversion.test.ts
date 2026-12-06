import { describe, expect, it } from "vitest";
import { bitrateOf, id3Size, planConversion, settingsKey, sourceBitrate } from "./audio-conversion";
import type { AudioInfo, MediaInfo } from "./types";

function audioFile(container: MediaInfo["container"], audio: Partial<AudioInfo>, extra: Partial<MediaInfo> = {}): MediaInfo {
  return {
    format: container === "m4a" ? "MP4" : (container ?? "").toUpperCase(),
    container,
    duration: 100,
    size: 1_600_000,
    video: null,
    audio: { codec: "aac", sampleRate: 44100, channels: 2, bitrate: null, canDecode: true, ...audio },
    ...extra,
  };
}

const video: MediaInfo["video"] = {
  codec: "avc",
  width: 1280,
  height: 720,
  rotation: 0,
  frameRate: 30,
  bitrate: 4_000_000,
  hdr: false,
  canDecode: true,
};

describe("settings", () => {
  it("keys quality only where it matters", () => {
    expect(settingsKey({ target: "mp3", level: "high" })).toBe("mp3:high");
    expect(settingsKey({ target: "wav", level: "high" })).toBe(settingsKey({ target: "wav", level: "max" }));
  });

  it("maps plain levels to bitrates", () => {
    expect(bitrateOf({ target: "mp3", level: "normal" })).toBe(128_000);
    expect(bitrateOf({ target: "mp3", level: "high" })).toBe(192_000);
    expect(bitrateOf({ target: "mp3", level: "max" })).toBe(320_000);
    expect(bitrateOf({ target: "m4a", level: "max" })).toBe(256_000);
    expect(bitrateOf({ target: "wav", level: "max" })).toBeNull();
    expect(bitrateOf({ target: "mp3", level: "high" }, 1)).toBe(96_000);
    expect(bitrateOf({ target: "m4a", level: "max" }, 1)).toBe(128_000);
  });
});

describe("id3Size", () => {
  it("reads the size of a leading ID3 tag", () => {
    expect(id3Size(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0x02, 0x01]))).toBe(10 + 257);
    expect(id3Size(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0x10, 0, 0x01, 0, 0]))).toBe(10 + 128 * 128 + 10);
  });

  it("ignores files without one", () => {
    expect(id3Size(new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0, 0, 0]))).toBe(0);
    expect(id3Size(new Uint8Array([0x49, 0x44]))).toBe(0);
  });
});

describe("sourceBitrate", () => {
  it("prefers the bitrate the file declares", () => {
    expect(sourceBitrate(audioFile("m4a", { bitrate: 96_000 }))).toBe(96_000);
  });

  it("estimates it from the size of audio files, without the tag", () => {
    expect(sourceBitrate(audioFile("mp3", { codec: "mp3" }))).toBe(128_000);
    expect(sourceBitrate(audioFile("mp3", { codec: "mp3" }), 400_000)).toBe(96_000);
  });

  it("cannot guess it inside a video", () => {
    expect(sourceBitrate(audioFile("mp4", {}, { video }))).toBeNull();
  });
});

describe("planConversion", () => {
  const mp3 = audioFile("mp3", { codec: "mp3" });

  it("gives back an MP3 that already has the chosen quality or less", () => {
    expect(planConversion(mp3, { target: "mp3", level: "normal" })).toEqual({ action: "keep" });
    expect(planConversion(mp3, { target: "mp3", level: "max" })).toEqual({ action: "keep" });
  });

  it("makes an MP3 smaller when a lower quality is chosen", () => {
    const loud = audioFile("mp3", { codec: "mp3" }, { size: 4_000_000 });
    expect(planConversion(loud, { target: "mp3", level: "normal" })).toEqual({
      action: "encode",
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 128_000 } },
    });
  });

  it("does not count a large cover image as audio", () => {
    const covered = audioFile("mp3", { codec: "mp3" }, { size: 2_600_000 });
    expect(planConversion(covered, { target: "mp3", level: "normal" }).action).toBe("encode");
    expect(planConversion(covered, { target: "mp3", level: "normal" }, 1_000_000)).toEqual({ action: "keep" });
  });

  it("encodes other formats to MP3 at the chosen bitrate, keeping the sample rate", () => {
    const song = audioFile("ogg", { codec: "opus", sampleRate: 48000, channels: 2 });
    expect(planConversion(song, { target: "mp3", level: "high" })).toEqual({
      action: "encode",
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 192_000 } },
    });
  });

  it("gives a mono voice note half the bitrate, for the same quality", () => {
    const voice = audioFile("ogg", { codec: "opus", sampleRate: 48000, channels: 1 });
    expect(planConversion(voice, { target: "mp3", level: "high" })).toEqual({
      action: "encode",
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 96_000 } },
    });
  });

  it("copies AAC into M4A without encoding again", () => {
    const adts = audioFile("aac", {}, { format: "ADTS", size: 600_000 });
    expect(planConversion(adts, { target: "m4a", level: "normal" })).toEqual({
      action: "copy",
      recipe: { container: "m4a", audio: { codec: "aac" } },
    });
    const clip = audioFile("mp4", { bitrate: 123_000 }, { video });
    expect(planConversion(clip, { target: "m4a", level: "normal" }).action).toBe("copy");
    expect(planConversion(clip, { target: "mp3", level: "normal" }).action).toBe("encode");
  });

  it("keeps an M4A as it is, but rewrites a QuickTime one", () => {
    const voice = audioFile("m4a", { bitrate: 64_000, channels: 1 });
    expect(planConversion(voice, { target: "m4a", level: "high" })).toEqual({ action: "keep" });
    const quicktime = audioFile("m4a", { bitrate: 64_000 }, { format: "QuickTime File Format" });
    expect(planConversion(quicktime, { target: "m4a", level: "high" }).action).toBe("copy");
  });

  it("resamples low sample rates for AAC, which only takes 44.1 or 48 kHz", () => {
    const phone = audioFile("wav", { codec: "pcm-s16", sampleRate: 16000, channels: 1 });
    expect(planConversion(phone, { target: "m4a", level: "normal" })).toEqual({
      action: "encode",
      recipe: { container: "m4a", audio: { codec: "aac", bitrate: 64_000, sampleRate: 44100 } },
    });
    expect(planConversion(phone, { target: "mp3", level: "normal" })).toEqual({
      action: "encode",
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 64_000 } },
    });
  });

  it("keeps PCM WAV files and decodes everything else to 16-bit WAV", () => {
    const wav = audioFile("wav", { codec: "pcm-s24" });
    expect(planConversion(wav, { target: "wav", level: "high" })).toEqual({ action: "keep" });
    const telephone = audioFile("wav", { codec: "ulaw" });
    expect(planConversion(telephone, { target: "wav", level: "high" })).toEqual({
      action: "encode",
      recipe: { container: "wav", audio: { codec: "pcm-s16" } },
    });
    expect(planConversion(mp3, { target: "wav", level: "high" }).action).toBe("encode");
  });

  it("fails on files without audio", () => {
    const silent = { ...audioFile("mov", {}, { video }), audio: null };
    expect(planConversion(silent, { target: "mp3", level: "high" })).toEqual({ action: "fail", problem: "no-audio" });
  });
});
