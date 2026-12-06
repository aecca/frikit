import { describe, expect, it } from "vitest";
import type { AudioInfo, VideoInfo, VideoMedia } from "~/lib/media/types";
import {
  compressPlan,
  defaultResolution,
  estimateBytes,
  initialChoice,
  resolutionChoices,
  roundedLeft,
  savedShare,
  scaledSize,
  secondsLeft,
} from "./logic";

function video(patch: Partial<VideoInfo> = {}): VideoInfo {
  return { codec: "avc", width: 1280, height: 720, rotation: 0, frameRate: 30, bitrate: 1_920_000, hdr: false, canDecode: true, ...patch };
}

function audio(patch: Partial<AudioInfo> = {}): AudioInfo {
  return { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 123_000, canDecode: true, ...patch };
}

function media(patch: Partial<VideoMedia> = {}): VideoMedia {
  return { format: "MP4", container: "mp4", duration: 20.03, size: 5_115_913, video: video(), audio: audio(), ...patch };
}

const phone = media({
  duration: 60,
  size: 129_000_000,
  video: video({ width: 1920, height: 1080, bitrate: 17_000_000 }),
  audio: audio({ bitrate: 256_000 }),
});

describe("resolutions", () => {
  it("offers only sizes clearly smaller than the source", () => {
    expect(resolutionChoices({ width: 3840, height: 2160 })).toEqual([1080, 720, 480, 360]);
    expect(resolutionChoices({ width: 1920, height: 1080 })).toEqual([720, 480, 360]);
    expect(resolutionChoices({ width: 1280, height: 720 })).toEqual([480, 360]);
    expect(resolutionChoices({ width: 720, height: 1280 })).toEqual([480, 360]);
    expect(resolutionChoices({ width: 1124, height: 1124 })).toEqual([720, 480, 360]);
    expect(resolutionChoices({ width: 641, height: 361 })).toEqual([]);
  });

  it("starts 4K and 1440p videos at 1080p", () => {
    expect(defaultResolution({ width: 3840, height: 2160 })).toBe(1080);
    expect(defaultResolution({ width: 1440, height: 2560 })).toBe(1080);
    expect(defaultResolution({ width: 1920, height: 1200 })).toBe("original");
    expect(defaultResolution({ width: 1280, height: 720 })).toBe("original");
  });

  it("scales by the short side and keeps even sizes", () => {
    expect(scaledSize({ width: 1280, height: 720 }, "original")).toEqual({ size: { width: 1280, height: 720 }, recipe: {} });
    expect(scaledSize({ width: 641, height: 361 }, "original")).toEqual({ size: { width: 642, height: 362 }, recipe: { width: 642 } });
    expect(scaledSize({ width: 1920, height: 1080 }, 720)).toEqual({ size: { width: 1280, height: 720 }, recipe: { height: 720 } });
    expect(scaledSize({ width: 1280, height: 720 }, 480)).toEqual({ size: { width: 854, height: 480 }, recipe: { height: 480 } });
    expect(scaledSize({ width: 720, height: 1280 }, 480)).toEqual({ size: { width: 480, height: 854 }, recipe: { width: 480 } });
    expect(scaledSize({ width: 1124, height: 1124 }, 720)).toEqual({ size: { width: 720, height: 720 }, recipe: { height: 720 } });
  });
});

describe("compressPlan", () => {
  it("computes the bitrate from bits per pixel", () => {
    const plan = compressPlan(phone, "balanced", "original");
    expect(plan.videoBitrate).toBe(Math.round(0.065 * 1920 * 1080 * 30));
    expect(plan.recipe).toEqual({
      container: "mp4",
      video: { codec: "avc", bitrate: plan.videoBitrate, frameRate: 30 },
      audio: { codec: "aac", bitrate: 128_000 },
    });
    expect(plan.bytes).toBe(estimateBytes(plan.videoBitrate, 128_000, 60));
    expect(plan.worthIt).toBe(true);
  });

  it("gives each preset a smaller or larger file", () => {
    const sizes = (["small", "balanced", "high"] as const).map((preset) => compressPlan(phone, preset, "original").bytes);
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
    expect(sizes[2]).toBeLessThan(phone.size * 0.5);
  });

  it("scales with the chosen resolution", () => {
    const plan = compressPlan(phone, "small", 720);
    expect(plan.size).toEqual({ width: 1280, height: 720 });
    expect(plan.videoBitrate).toBe(Math.round(0.04 * 1280 * 720 * 30));
    expect(plan.recipe.video).toEqual({ codec: "avc", bitrate: plan.videoBitrate, frameRate: 30, height: 720 });
  });

  it("never goes above the source bitrate", () => {
    const plan = compressPlan(media(), "high", "original");
    expect(plan.videoBitrate).toBe(1_920_000);
    expect(plan.worthIt).toBe(false);
  });

  it("weighs frames above 30 per second at half and tells the encoder the real rate", () => {
    const screen = media({
      duration: 10,
      size: 6_618_231,
      video: video({ codec: "hevc", width: 1124, height: 1124, frameRate: 60, bitrate: 5_288_000 }),
      audio: null,
    });
    const plan = compressPlan(screen, "balanced", "original");
    expect(plan.videoBitrate).toBe(Math.round(0.065 * 1124 * 1124 * 45));
    expect(plan.recipe).toEqual({ container: "mp4", video: { codec: "avc", bitrate: plan.videoBitrate, frameRate: 60 }, audio: false });
    expect(plan.audioBitrate).toBe(0);
  });

  it("keeps a floor for small videos", () => {
    const tiny = media({ duration: 6, size: 627_354, video: video({ codec: "vp9", width: 641, height: 361, bitrate: 700_000 }) });
    expect(compressPlan(tiny, "small", "original").videoBitrate).toBe(300_000);
    expect(compressPlan(tiny, "small", "original").recipe.video).toEqual({ codec: "avc", bitrate: 300_000, frameRate: 30, width: 642 });
  });

  it("caps 4K videos kept at full size", () => {
    const uhd = media({ duration: 30, size: 170_000_000, video: video({ width: 3840, height: 2160, bitrate: 45_000_000 }) });
    expect(compressPlan(uhd, "small", "original").videoBitrate).toBe(4_000_000);
    expect(compressPlan(uhd, "high", "original").videoBitrate).toBe(14_000_000);
  });

  it("copies AAC audio at a reasonable bitrate", () => {
    const plan = compressPlan(media(), "balanced", 480);
    expect(plan.copyAudio).toBe(true);
    expect(plan.recipe.audio).toEqual({});
    expect(plan.audioBitrate).toBe(123_000);
  });

  it("re-encodes heavy or non-AAC audio, lighter for the smallest preset", () => {
    expect(compressPlan(media(), "small", 480).recipe.audio).toEqual({ codec: "aac", bitrate: 96_000 });
    expect(compressPlan(phone, "high", 720).recipe.audio).toEqual({ codec: "aac", bitrate: 128_000 });
    expect(compressPlan(media({ audio: audio({ codec: "opus", bitrate: 96_000 }) }), "balanced", 480).recipe.audio).toEqual({
      codec: "aac",
      bitrate: 128_000,
    });
  });

  it("uses 96 kbps for mono and copies light mono AAC", () => {
    expect(compressPlan(media({ audio: audio({ channels: 1, bitrate: 48_000 }) }), "high", 480).recipe.audio).toEqual({});
    expect(compressPlan(media({ audio: audio({ codec: "opus", channels: 1 }) }), "high", 480).recipe.audio).toEqual({
      codec: "aac",
      bitrate: 96_000,
    });
  });
});

describe("initialChoice", () => {
  it("starts at the balanced preset when it saves space", () => {
    expect(initialChoice(phone)).toEqual({ preset: "balanced", resolution: "original" });
  });

  it("starts at the basic preset when only that one saves space", () => {
    expect(initialChoice(media())).toEqual({ preset: "small", resolution: "original" });
  });

  it("keeps the balanced preset when nothing at that size saves space", () => {
    const lean = media({ video: video({ bitrate: 500_000 }), audio: null, size: 1_300_000 });
    expect(initialChoice(lean)).toEqual({ preset: "balanced", resolution: "original" });
  });

  it("starts 4K videos at 1080p", () => {
    const uhd = media({ duration: 30, size: 170_000_000, video: video({ width: 3840, height: 2160, bitrate: 45_000_000 }) });
    expect(initialChoice(uhd)).toEqual({ preset: "balanced", resolution: 1080 });
  });
});

describe("estimateBytes", () => {
  it("adds video and audio over the duration plus the container", () => {
    expect(estimateBytes(1_000_000, 128_000, 8)).toBe(Math.round(1_128_000 * 1.01));
    expect(estimateBytes(1_000_000, 0, -1)).toBe(0);
  });
});

describe("savedShare", () => {
  it("returns the share saved", () => {
    expect(savedShare(1000, 250)).toBe(0.75);
    expect(savedShare(1000, 1200)).toBe(0);
    expect(savedShare(0, 10)).toBe(0);
  });
});

describe("time left", () => {
  it("waits until the estimate is steady", () => {
    expect(secondsLeft(1, 0.5)).toBeNull();
    expect(secondsLeft(10, 0.02)).toBeNull();
    expect(secondsLeft(10, null)).toBeNull();
    expect(secondsLeft(10, 1)).toBeNull();
    expect(secondsLeft(10, 0.25)).toBe(30);
  });

  it("rounds to five seconds or whole minutes", () => {
    expect(roundedLeft(3)).toEqual({ value: 5, unit: "s" });
    expect(roundedLeft(12)).toEqual({ value: 15, unit: "s" });
    expect(roundedLeft(54)).toEqual({ value: 55, unit: "s" });
    expect(roundedLeft(58)).toEqual({ value: 1, unit: "min" });
    expect(roundedLeft(150)).toEqual({ value: 3, unit: "min" });
  });
});
