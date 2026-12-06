import { describe, expect, it } from "vitest";
import { fadeGain, type MediaInfo } from "~/lib/media/types";
import {
  barPeaks,
  fadeLength,
  outputsFor,
  peakScale,
  planFor,
  sameLabel,
  sourceLabel,
  targetBitrate,
} from "./logic";

function info(container: MediaInfo["container"], codec: string, extra: Partial<MediaInfo> = {}, channels = 2): MediaInfo {
  return {
    format: "",
    container,
    duration: 200,
    size: 200 * 24000,
    video: null,
    audio: { codec, sampleRate: 44100, channels, bitrate: null, canDecode: true },
    ...extra,
  };
}

const none = { start: false, end: false };

describe("outputsFor", () => {
  it("offers the original format first and never twice", () => {
    expect(outputsFor(info("mp3", "mp3"), "a.mp3", true)).toEqual(["same", "m4a", "ringtone"]);
    expect(outputsFor(info("m4a", "aac"), "a.m4a", true)).toEqual(["same", "mp3", "ringtone"]);
    expect(outputsFor(info("wav", "pcm-s16"), "a.wav", true)).toEqual(["same", "mp3", "m4a", "ringtone"]);
  });

  it("does not offer a ringtone apart when the file already is one", () => {
    expect(outputsFor(info("m4a", "aac"), "tono.m4r", true)).toEqual(["same", "mp3"]);
    expect(outputsFor(info("m4a", "aac"), "tono.m4r", false)).toEqual(["same"]);
  });

  it("keeps only what can be copied when the browser cannot decode", () => {
    expect(outputsFor(info("mp3", "mp3"), "a.mp3", false)).toEqual(["same"]);
    expect(outputsFor(info("m4a", "aac"), "a.m4a", false)).toEqual(["same", "ringtone"]);
    expect(outputsFor(info("aac", "aac"), "a.aac", false)).toEqual(["same", "m4a", "ringtone"]);
    expect(outputsFor(info("wav", "pcm-s16"), "a.wav", false)).toEqual(["same"]);
    expect(outputsFor(info("ogg", "opus"), "a.ogg", false)).toEqual([]);
    expect(outputsFor(info("flac", "flac"), "a.flac", false)).toEqual([]);
  });

  it("offers nothing without audio", () => {
    expect(outputsFor({ ...info("m4a", "aac"), audio: null }, "a.m4a", true)).toEqual([]);
  });
});

describe("labels", () => {
  it("names the format after the file when it matches", () => {
    expect(sourceLabel(info("ogg", "opus"), "nota.opus")).toBe("OPUS");
    expect(sourceLabel(info("m4a", "aac"), "voz.m4a")).toBe("M4A");
    expect(sourceLabel(info("flac", "flac"), "disco.flac")).toBe("FLAC");
    expect(sourceLabel(info("webm", "opus"), "grabacion.weba")).toBe("WebM");
    expect(sourceLabel(info("mp3", "mp3"), "sin-extension")).toBe("MP3");
  });

  it("turns FLAC into WAV, since FLAC cannot be cut without encoding it again", () => {
    expect(sameLabel(info("flac", "flac"), "disco.flac")).toBe("WAV");
    expect(sameLabel(info("mp3", "mp3"), "cancion.mp3")).toBe("MP3");
  });
});

describe("planFor", () => {
  const span: [number, number] = [12, 42];

  it("copies MP3 frames when nothing changes the sound", () => {
    expect(planFor("same", info("mp3", "mp3"), "cancion.mp3", span, none)).toEqual({ kind: "frames", extension: "mp3" });
  });

  it("encodes MP3 again, at its own bitrate, when its frames cannot be copied", () => {
    expect(planFor("same", info("mp3", "mp3"), "cancion.mp3", span, none, { frames: false })).toMatchObject({
      kind: "convert",
      recipe: { container: "mp3", audio: { codec: "mp3", bitrate: 192000, fadeIn: 0, fadeOut: 0 } },
    });
  });

  it("cuts WAV exactly, encoding it again in its own format", () => {
    expect(planFor("same", info("wav", "pcm-s24"), "toma.wav", span, none)).toEqual({
      kind: "convert",
      recipe: {
        container: "wav",
        video: false,
        audio: { fadeIn: 0, fadeOut: 0 },
        trim: { start: 12, end: 42 },
        exact: true,
      },
      extension: "wav",
      copy: false,
    });
  });

  it("copies AAC through the media module", () => {
    expect(planFor("same", info("m4a", "aac"), "voz.m4a", span, none)).toEqual({
      kind: "convert",
      recipe: { container: "m4a", video: false, audio: {}, trim: { start: 12, end: 42 } },
      extension: "m4a",
      copy: true,
    });
    expect(planFor("ringtone", info("m4a", "aac"), "voz.m4a", span, none)).toMatchObject({
      recipe: { container: "m4a", audio: { codec: "aac" } },
      extension: "m4r",
      copy: true,
    });
  });

  it("encodes again with fades, keeping a bitrate close to the original", () => {
    const plan = planFor("same", info("mp3", "mp3", { size: 200 * 16000 }), "cancion.mp3", span, { start: true, end: true });
    expect(plan).toEqual({
      kind: "convert",
      recipe: {
        container: "mp3",
        video: false,
        audio: { codec: "mp3", bitrate: 128000, fadeIn: 2, fadeOut: 2 },
        trim: { start: 12, end: 42 },
      },
      extension: "mp3",
      copy: false,
    });
  });

  it("always encodes Opus, Vorbis and FLAC, which cannot be cut by copying", () => {
    const voice = info("ogg", "opus", { size: 14 * 3700, duration: 14 }, 1);
    expect(planFor("same", voice, "nota.opus", span, none)).toMatchObject({
      recipe: { container: "ogg", audio: { codec: "opus", bitrate: 32000, fadeIn: 0, fadeOut: 0 } },
      extension: "opus",
    });
    expect(planFor("same", info("ogg", "vorbis"), "a.ogg", span, none)).toMatchObject({ recipe: { audio: { codec: "opus" } } });
    expect(planFor("same", info("flac", "flac"), "disco.flac", span, none)).toMatchObject({
      recipe: { container: "wav", audio: { codec: undefined, bitrate: undefined } },
      extension: "wav",
    });
  });

  it("keeps ringtones under 40 seconds, leaving room for the last audio frame", () => {
    const plan = planFor("ringtone", info("mp3", "mp3"), "cancion.mp3", [10, 100], none);
    expect(plan).toMatchObject({ recipe: { trim: { start: 10 }, audio: { codec: "aac", bitrate: 160000 } } });
    const end = plan?.kind === "convert" ? plan.recipe.trim?.end : undefined;
    expect(end).toBeGreaterThan(49.9);
    expect(end).toBeLessThan(50);
    expect(planFor("ringtone", info("m4a", "aac"), "voz.m4a", [10, 30], none)).toMatchObject({ recipe: { trim: { start: 10, end: 30 } } });
  });

  it("keeps a .opus or .weba extension for the same format", () => {
    expect(planFor("same", info("webm", "opus"), "nota.weba", span, none)?.extension).toBe("weba");
    expect(planFor("same", info("m4a", "aac"), "tono.m4r", span, none)?.extension).toBe("m4r");
  });
});

describe("targetBitrate", () => {
  it("follows the original bitrate within sensible limits", () => {
    expect(targetBitrate("mp3", info("mp3", "mp3", { size: 200 * 24000 }))).toBe(192000);
    expect(targetBitrate("mp3", info("mp3", "mp3", { size: 200 * 40000 }))).toBe(192000);
    expect(targetBitrate("aac", info("mp3", "mp3", { size: 200 * 16000 }))).toBe(128000);
    expect(targetBitrate("mp3", info("ogg", "opus", { size: 200 * 3700 }, 1))).toBe(48000);
  });

  it("uses the upper limit for lossless sources", () => {
    expect(targetBitrate("mp3", info("wav", "pcm-s16"))).toBe(192000);
    expect(targetBitrate("aac", info("flac", "flac", {}, 1))).toBe(96000);
  });

  it("prefers the bitrate the file declares", () => {
    const declared = info("m4a", "aac");
    if (declared.audio) declared.audio.bitrate = 64000;
    expect(targetBitrate("aac", declared)).toBe(64000);
  });
});

describe("fades", () => {
  it("lasts two seconds, or a quarter of short cuts", () => {
    expect(fadeLength([0, 30])).toBe(2);
    expect(fadeLength([10, 14])).toBe(1);
  });

  it("rises and falls smoothly", () => {
    expect(fadeGain(0, 10, 2, 2)).toBe(0);
    expect(fadeGain(1, 10, 2, 2)).toBeCloseTo(0.5);
    expect(fadeGain(5, 10, 2, 2)).toBe(1);
    expect(fadeGain(10, 10, 2, 2)).toBe(0);
    expect(fadeGain(0, 10, 0, 2)).toBe(1);
  });
});

describe("waveform", () => {
  it("keeps the loudest peak of each bar", () => {
    expect(Array.from(barPeaks(Float32Array.from([0.1, 0.5, 0.2, 0.3, 1.2, 0]), 3))).toEqual([
      Math.fround(0.5),
      Math.fround(0.3),
      1,
    ]);
    expect(barPeaks(Float32Array.from([0.4]), 2)).toEqual(Float32Array.from([0.4, 0.4]));
  });

  it("scales quiet recordings up, but not without limit", () => {
    expect(peakScale(Float32Array.from([0.5, 0.2]))).toBe(2);
    expect(peakScale(Float32Array.from([0.01]))).toBe(4);
    expect(peakScale(Float32Array.from([1.06]))).toBe(1);
  });
});
