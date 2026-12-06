import { describe, expect, it } from "vitest";
import type { AudioInfo, MediaInfo, VideoInfo, VideoMedia } from "~/lib/media/types";
import { convertPlan } from "./logic";

function video(patch: Partial<VideoInfo> = {}): VideoInfo {
  return { codec: "avc", width: 1280, height: 720, rotation: 0, frameRate: 30, bitrate: 1_920_000, hdr: false, canDecode: true, ...patch };
}

function audio(patch: Partial<AudioInfo> = {}): AudioInfo {
  return { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 123_000, canDecode: true, ...patch };
}

function media(patch: Partial<MediaInfo> = {}): VideoMedia {
  return { format: "MP4", container: "mp4", duration: 20, size: 5_100_000, video: video(), audio: audio(), ...patch } as VideoMedia;
}

const iphone = media({
  format: "QuickTime File Format",
  container: "mov",
  duration: 10,
  size: 6_618_231,
  video: video({ codec: "hevc", width: 1124, height: 1124, frameRate: 60, bitrate: 5_288_000 }),
  audio: null,
});

const webm = media({
  format: "WebM",
  container: "webm",
  duration: 6,
  size: 627_354,
  video: video({ codec: "vp9", width: 641, height: 361, bitrate: 700_000 }),
  audio: audio({ codec: "opus", bitrate: null }),
});

describe("convertPlan to MP4", () => {
  it("copies H.264 and AAC without re-encoding", () => {
    expect(convertPlan(media({ container: "mov" }), "mp4", true)).toEqual({
      recipe: { container: "mp4", video: {}, audio: {} },
      video: "copy",
    });
  });

  it("copies rotated H.264 too, since MP4 keeps the rotation", () => {
    expect(convertPlan(media({ video: video({ rotation: 90, width: 720, height: 1280 }) }), "mp4", true)).toMatchObject({ video: "copy" });
  });

  it("re-encodes H.265 to H.264 with more bits and the real frame rate", () => {
    const plan = convertPlan(iphone, "mp4", true);
    expect(plan).toEqual({
      recipe: { container: "mp4", video: { codec: "avc", bitrate: Math.round(5_288_000 / 0.6), frameRate: 60 }, audio: false },
      video: "encode",
    });
  });

  it("keeps H.265 in an MP4 when the browser cannot decode it", () => {
    const plan = convertPlan(media({ ...iphone, video: video({ ...iphone.video, canDecode: false }) }), "mp4", true);
    expect(plan).toEqual({ recipe: { container: "mp4", video: {}, audio: false }, video: "keep" });
    expect(convertPlan(iphone, "mp4", false)).toMatchObject({ video: "keep" });
  });

  it("re-encodes VP9 and Opus from WebM", () => {
    expect(convertPlan(webm, "mp4", true)).toEqual({
      recipe: {
        container: "mp4",
        video: { codec: "avc", bitrate: Math.round(700_000 / 0.6), frameRate: 30 },
        audio: { codec: "aac", bitrate: 160_000 },
      },
      video: "encode",
    });
  });

  it("keeps audio it cannot decode when MP4 can hold it", () => {
    const plan = convertPlan(media({ container: "mkv", audio: audio({ codec: "ac3", canDecode: false }) }), "mp4", true);
    expect(plan).toMatchObject({ recipe: { audio: {} } });
  });

  it("uses 96 kbps AAC for mono audio", () => {
    const plan = convertPlan(media({ audio: audio({ codec: "opus", channels: 1 }) }), "mp4", true);
    expect(plan).toMatchObject({ recipe: { audio: { codec: "aac", bitrate: 96_000 } } });
  });

  it("explains what stops the conversion", () => {
    expect(convertPlan(media({ video: null }), "mp4", true)).toEqual({ problem: "no-video" });
    expect(convertPlan(webm, "mp4", false)).toEqual({ problem: "browser" });
    expect(convertPlan(media({ video: video({ codec: "prores", canDecode: false }) }), "mp4", true)).toEqual({ problem: "video-codec" });
  });
});

describe("convertPlan to WebM", () => {
  it("copies VP9 and Opus", () => {
    expect(convertPlan(webm, "webm", true)).toEqual({ recipe: { container: "webm", video: {}, audio: {} }, video: "copy" });
  });

  it("re-encodes H.264 to VP9 with fewer bits and AAC to Opus", () => {
    expect(convertPlan(media(), "webm", true)).toEqual({
      recipe: {
        container: "webm",
        video: { codec: "vp9", bitrate: Math.round(1_920_000 * 0.6), frameRate: 30 },
        audio: { codec: "opus", bitrate: 128_000, channels: 2 },
      },
      video: "encode",
    });
  });

  it("re-encodes rotated video because WebM cannot store the rotation", () => {
    const rotated = media({ ...webm, video: video({ ...webm.video, rotation: 90 }) });
    expect(convertPlan(rotated, "webm", true)).toMatchObject({ video: "encode", recipe: { video: { codec: "vp9" } } });
  });

  it("downmixes surround audio to stereo Opus", () => {
    expect(convertPlan(media({ audio: audio({ channels: 6, bitrate: 384_000 }) }), "webm", true)).toMatchObject({
      recipe: { audio: { codec: "opus", bitrate: 128_000, channels: 2 } },
    });
  });

  it("does not keep H.265 in WebM", () => {
    const plan = convertPlan(media({ ...iphone, video: video({ ...iphone.video, canDecode: false }) }), "webm", true);
    expect(plan).toEqual({ problem: "video-codec" });
  });
});
