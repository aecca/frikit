import { describe, expect, it } from "vitest";
import type { AudioInfo, VideoInfo, VideoMedia } from "./types";
import { encoderFrameRate, equivalentBitrate, motionRate, sourceBitrates } from "./video-bitrate";

function video(patch: Partial<VideoInfo> = {}): VideoInfo {
  return { codec: "avc", width: 1280, height: 720, rotation: 0, frameRate: 30, bitrate: 1_920_000, hdr: false, canDecode: true, ...patch };
}

function audio(patch: Partial<AudioInfo> = {}): AudioInfo {
  return { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 123_000, canDecode: true, ...patch };
}

function media(patch: Partial<VideoMedia> = {}): VideoMedia {
  return { format: "MP4", container: "mp4", duration: 20.03, size: 5_115_913, video: video(), audio: audio(), ...patch };
}

describe("encoderFrameRate", () => {
  it("snaps to the nearest standard rate", () => {
    expect(encoderFrameRate(30)).toBe(30);
    expect(encoderFrameRate(29.97)).toBeCloseTo(30000 / 1001, 6);
    expect(encoderFrameRate(60.0)).toBe(60);
    expect(encoderFrameRate(59.9)).toBeCloseTo(60000 / 1001, 6);
    expect(encoderFrameRate(24.2)).toBe(24);
    expect(encoderFrameRate(25)).toBe(25);
    expect(encoderFrameRate(120)).toBe(120);
  });

  it("rounds variable rates up so no frame is dropped below 30 or 60", () => {
    expect(encoderFrameRate(22)).toBe(30);
    expect(encoderFrameRate(14.9)).toBe(30);
    expect(encoderFrameRate(45)).toBe(60);
    expect(encoderFrameRate(75)).toBe(90);
    expect(encoderFrameRate(1000)).toBe(240);
  });

  it("assumes 30 when the rate is unknown", () => {
    expect(encoderFrameRate(null)).toBe(30);
    expect(encoderFrameRate(Number.NaN)).toBe(30);
  });
});

describe("motionRate", () => {
  it("counts frames above 30 at half weight", () => {
    expect(motionRate(24)).toBe(24);
    expect(motionRate(30)).toBe(30);
    expect(motionRate(60)).toBe(45);
    expect(motionRate(null)).toBe(30);
  });
});

describe("sourceBitrates", () => {
  it("uses the measured bitrates", () => {
    expect(sourceBitrates(media())).toEqual({ video: 1_920_000, audio: 123_000, total: (5_115_913 * 8) / 20.03 });
  });

  it("derives the video bitrate from the size when it is unknown", () => {
    const webm = media({ duration: 6.01, size: 627_354, video: video({ codec: "vp9", bitrate: null }), audio: audio({ codec: "opus", bitrate: null }) });
    const { video: rate, audio: sound } = sourceBitrates(webm);
    expect(sound).toBe(128_000);
    expect(rate).toBeCloseTo((627_354 * 8) / 6.01 - 128_000, 0);
  });

  it("knows what uncompressed audio weighs", () => {
    const wav = sourceBitrates(media({ audio: audio({ codec: "pcm-s16", bitrate: null, sampleRate: 48000, channels: 2 }) }));
    expect(wav.audio).toBe(1_536_000);
  });
});

describe("equivalentBitrate", () => {
  it("caps very heavy sources", () => {
    const prores = media({ video: video({ codec: "prores", width: 1920, height: 1080, bitrate: 147_000_000 }) });
    expect(equivalentBitrate(prores, "avc")).toBe(Math.round(0.25 * 1920 * 1080 * 30));
  });

  it("keeps a floor for starved sources", () => {
    const starved = media({ video: video({ codec: "vp9", width: 1920, height: 1080, bitrate: 200_000 }) });
    expect(equivalentBitrate(starved, "avc")).toBe(Math.round(0.04 * 1920 * 1080 * 30));
    expect(equivalentBitrate(media({ video: video({ width: 320, height: 240, bitrate: 50_000 }) }), "avc")).toBe(300_000);
  });

  it("estimates the bitrate from the size when the file does not say it", () => {
    const unknown = media({ duration: 10, size: 2_500_000, video: video({ bitrate: null }), audio: audio({ bitrate: 128_000 }) });
    expect(equivalentBitrate(unknown, "vp9")).toBe(Math.round((2_000_000 - 128_000) * 0.6));
  });
});
