import { describe, expect, it } from "vitest";
import type { MediaInfo } from "~/lib/media/types";
import { captureSupport, displayProblem, screenBitrate, screenRecipe, screenTypes } from "./logic";

function failure(name: string, message = "") {
  const error = new Error(message);
  error.name = name;
  return error;
}

function recorded(video: Partial<NonNullable<MediaInfo["video"]>> | null, audio: Partial<NonNullable<MediaInfo["audio"]>> | null): MediaInfo {
  return {
    format: "WebM",
    container: "webm",
    duration: 12,
    size: 3_000_000,
    video: video && { codec: "avc", width: 1920, height: 1080, rotation: 0, frameRate: 30, bitrate: null, hdr: false, canDecode: true, ...video },
    audio: audio && { codec: "opus", sampleRate: 48000, channels: 2, bitrate: null, canDecode: true, ...audio },
  };
}

describe("captureSupport", () => {
  it("needs screen capture and a recorder", () => {
    expect(captureSupport({ display: true, recorder: true, touch: false })).toBe("ok");
    expect(captureSupport({ display: true, recorder: true, touch: true })).toBe("ok");
  });

  it("tells phones apart from old browsers", () => {
    expect(captureSupport({ display: false, recorder: true, touch: true })).toBe("phone");
    expect(captureSupport({ display: false, recorder: true, touch: false })).toBe("browser");
    expect(captureSupport({ display: true, recorder: false, touch: false })).toBe("browser");
  });
});

describe("displayProblem", () => {
  it("stays quiet when the person closes the picker", () => {
    expect(displayProblem(failure("NotAllowedError", "Permission denied"))).toBe("cancelled");
    expect(displayProblem(failure("AbortError"))).toBe("cancelled");
  });

  it("explains a system that blocks screen capture", () => {
    expect(displayProblem(failure("NotAllowedError", "Permission denied by system"))).toBe("system");
  });

  it("falls back for anything else", () => {
    expect(displayProblem(failure("NotReadableError"))).toBe("failed");
    expect(displayProblem(undefined)).toBe("failed");
  });
});

describe("screenBitrate", () => {
  it("scales with the picture", () => {
    expect(screenBitrate(1920, 1080, 30)).toBe(Math.round(0.06 * 1920 * 1080 * 30));
    expect(screenBitrate(1280, 720, 30)).toBeLessThan(screenBitrate(1920, 1080, 30));
  });

  it("stays within limits", () => {
    expect(screenBitrate(320, 240, 30)).toBe(1_000_000);
    expect(screenBitrate(3840, 2160, 60)).toBe(8_000_000);
    expect(screenBitrate(0, 0, null)).toBe(1_000_000);
  });
});

describe("screenRecipe", () => {
  it("keeps H.264 and turns Opus into AAC", () => {
    expect(screenRecipe(recorded({}, {}))).toEqual({ container: "mp4", video: {}, audio: { codec: "aac", bitrate: 128_000 } });
  });

  it("only rewraps H.264 with AAC", () => {
    expect(screenRecipe(recorded({}, { codec: "aac" }))).toEqual({ container: "mp4", video: {}, audio: {} });
  });

  it("re-encodes VP8 and VP9 with a set bitrate", () => {
    const recipe = screenRecipe(recorded({ codec: "vp8", width: 1280, height: 720 }, null));
    expect(recipe).toEqual({ container: "mp4", video: { codec: "avc", bitrate: screenBitrate(1280, 720, 30) }, audio: false });
  });

  it("prefers formats that turn into MP4 without re-encoding", () => {
    expect(screenTypes[0]).toBe("video/webm;codecs=h264,opus");
    expect(screenTypes.at(-1)).toBe("video/webm");
  });
});
