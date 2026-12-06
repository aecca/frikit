import { describe, expect, it } from "vitest";
import type { AudioInfo, Container, MediaSignature, VideoInfo } from "~/lib/media/types";
import { type Clip, clipSize, mergeBitrate, mergePlan, sizeChoices, totalDuration } from "./logic";

const capable = { video: true, audio: true };

function clip({
  container = "mp4",
  duration = 10,
  video = {},
  audio = {},
  signature = { video: "avc|1280|720|0|aa", audio: "mp4a|48000|2|bb" },
}: {
  container?: Container | null;
  duration?: number;
  video?: Partial<VideoInfo>;
  audio?: Partial<AudioInfo> | null;
  signature?: MediaSignature;
} = {}): Clip {
  return {
    info: {
      format: "MP4",
      container,
      duration,
      size: 5_000_000,
      video: {
        codec: "avc",
        width: 1280,
        height: 720,
        rotation: 0,
        frameRate: 30,
        bitrate: 2_000_000,
        hdr: false,
        canDecode: true,
        ...video,
      },
      audio: audio && { codec: "aac", sampleRate: 48000, channels: 2, bitrate: 128_000, canDecode: true, ...audio },
    },
    signature,
  };
}

describe("sizeChoices", () => {
  it("lists each size once, in order", () => {
    const clips = [clip(), clip({ video: { width: 720, height: 1280 } }), clip(), clip({ video: { width: 641, height: 361 } })];
    expect(sizeChoices(clips)).toEqual([
      { width: 1280, height: 720 },
      { width: 720, height: 1280 },
      { width: 642, height: 362 },
    ]);
  });

  it("rounds odd sizes to even ones", () => {
    expect(clipSize(clip({ video: { width: 641, height: 361 } }))).toEqual({ width: 642, height: 362 });
  });

  it("is empty without clips", () => {
    expect(sizeChoices([])).toEqual([]);
  });
});

describe("totalDuration", () => {
  it("adds up every clip", () => {
    expect(totalDuration([clip({ duration: 6.04 }), clip({ duration: 20.03 })])).toBeCloseTo(26.07, 5);
    expect(totalDuration([])).toBe(0);
  });
});

describe("mergePlan", () => {
  it("joins without re-encoding when every clip matches", () => {
    const plan = mergePlan([clip(), clip()], null, capable);
    expect(plan.mode).toBe("copy");
    expect(plan.recipe).toEqual({ container: "mp4", video: "copy", audio: "copy" });
    expect(plan.blocked).toEqual([]);
  });

  it("keeps the container of the first clip when copying", () => {
    const signature = { video: "vp09|640|360|0|", audio: "opus|48000|2|cc" };
    const plan = mergePlan([clip({ container: "webm", signature }), clip({ container: "webm", signature })], null, capable);
    expect(plan.recipe.container).toBe("webm");
  });

  it("copies with no WebCodecs at all", () => {
    expect(mergePlan([clip(), clip()], null, { video: false, audio: false })).toMatchObject({ mode: "copy", blocked: [] });
  });

  it("re-encodes the audio when only the video matches", () => {
    const other = clip({ audio: { sampleRate: 44100, channels: 1 }, signature: { video: "avc|1280|720|0|aa", audio: "mp4a|44100|1|dd" } });
    const plan = mergePlan([clip(), other], null, capable);
    expect(plan.mode).toBe("copy");
    expect(plan.recipe.video).toBe("copy");
    expect(plan.recipe.audio).toEqual({ codec: "aac", bitrate: 160_000 });
  });

  it("fills silence when a clip has no sound", () => {
    const silent = clip({ audio: null, signature: { video: "avc|1280|720|0|aa", audio: null } });
    expect(mergePlan([clip(), silent], null, capable).recipe.audio).toEqual({ codec: "aac", bitrate: 160_000 });
  });

  it("uses Opus for sound added to a WebM", () => {
    const signature = { video: "vp09|640|360|0|", audio: null };
    const plan = mergePlan(
      [clip({ container: "webm", signature, audio: null }), clip({ container: "webm", signature, audio: { codec: "opus", channels: 1 } })],
      null,
      capable,
    );
    expect(plan.recipe.audio).toEqual({ codec: "opus", bitrate: 64_000 });
  });

  it("leaves the audio out when no clip has any", () => {
    const signature = { video: "avc|1280|720|0|aa", audio: null };
    expect(mergePlan([clip({ audio: null, signature }), clip({ audio: null, signature })], null, capable).recipe.audio).toBe(false);
  });

  it("re-encodes to the first clip's size when the videos differ", () => {
    const vertical = clip({ video: { width: 720, height: 1280 }, signature: { video: "avc|1280|720|90|ee", audio: "mp4a|48000|2|bb" } });
    const plan = mergePlan([vertical, clip()], null, capable);
    expect(plan.mode).toBe("encode");
    expect(plan.size).toEqual({ width: 720, height: 1280 });
    expect(plan.recipe).toMatchObject({ container: "mp4", video: { codec: "avc", width: 720, height: 1280 }, audio: "copy" });
  });

  it("re-encodes to the size the person picks", () => {
    const small = clip({ video: { width: 640, height: 360 }, signature: { video: "avc|640|360|0|ff", audio: "mp4a|48000|2|bb" } });
    const plan = mergePlan([clip(), small], { width: 640, height: 360 }, capable);
    expect(plan.recipe.video).toMatchObject({ width: 640, height: 360 });
  });

  it("ignores a size that no clip has", () => {
    const small = clip({ video: { width: 640, height: 360 }, signature: { video: "avc|640|360|0|ff", audio: "mp4a|48000|2|bb" } });
    expect(mergePlan([clip(), small], { width: 300, height: 300 }, capable).size).toEqual({ width: 1280, height: 720 });
  });

  it("converts matching Opus audio to AAC when re-encoding into MP4", () => {
    const signature = { video: "vp09|640|360|0|", audio: "opus|48000|2|cc" };
    const webm = clip({ container: "webm", video: { codec: "vp9" }, audio: { codec: "opus" }, signature });
    const plan = mergePlan([webm, clip({ signature: { video: "avc|1280|720|0|aa", audio: "opus|48000|2|cc" }, audio: { codec: "opus" } })], null, capable);
    expect(plan.mode).toBe("encode");
    expect(plan.recipe.audio).toEqual({ codec: "aac", bitrate: 160_000 });
  });

  it("re-encodes when the first clip has an unknown container", () => {
    expect(mergePlan([clip({ container: null }), clip()], null, capable).mode).toBe("encode");
  });

  it("points at the clips the browser cannot decode", () => {
    const hevc = clip({ video: { codec: "hevc", canDecode: false }, signature: { video: "hev1|1280|720|0|99", audio: "mp4a|48000|2|bb" } });
    expect(mergePlan([clip(), hevc], null, capable).blocked).toEqual([{ index: 1, problem: "video-codec" }]);
    const mute = clip({ audio: { canDecode: false }, signature: { video: "avc|1280|720|0|aa", audio: "mp4a|8000|1|00" } });
    expect(mergePlan([clip(), mute], null, capable).blocked).toEqual([{ index: 1, problem: "audio-codec" }]);
  });

  it("blocks re-encoding in a browser without WebCodecs", () => {
    const other = clip({ video: { width: 640, height: 360 }, signature: { video: "avc|640|360|0|ff", audio: "mp4a|48000|2|bb" } });
    const plan = mergePlan([clip(), other], null, { video: false, audio: false });
    expect(plan.blocked.map((entry) => entry.problem)).toEqual(["browser", "browser"]);
  });
});

describe("mergeBitrate", () => {
  it("follows the best source, scaled to the output size", () => {
    const bitrate = mergeBitrate([clip(), clip({ video: { bitrate: 1_000_000 } })], { width: 1280, height: 720 });
    expect(bitrate).toBeGreaterThan(1_800_000);
    expect(bitrate).toBeLessThan(2_200_000);
  });

  it("stays within sensible limits", () => {
    const size = { width: 1280, height: 720 };
    const pixels = 1280 * 720 * 30;
    expect(mergeBitrate([clip({ video: { bitrate: 50_000 } })], size)).toBe(Math.round(0.04 * pixels));
    expect(mergeBitrate([clip({ video: { bitrate: 90_000_000 } })], size)).toBe(Math.round(0.15 * pixels));
    expect(mergeBitrate([clip({ video: { width: 160, height: 90, bitrate: 50_000 } })], { width: 160, height: 90 })).toBe(500_000);
  });

  it("raises the bitrate for a smaller clip scaled up", () => {
    const small = clip({ video: { width: 640, height: 360, bitrate: 800_000 } });
    expect(mergeBitrate([small], { width: 1280, height: 720 })).toBeGreaterThan(mergeBitrate([small], { width: 640, height: 360 }));
  });
});
