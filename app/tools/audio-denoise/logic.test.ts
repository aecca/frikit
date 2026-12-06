import { describe, expect, it } from "vitest";
import { denoisedName, latency, outputRate, outputRecipe, placeOutput, stageProgress, targetOf } from "./logic";

describe("targetOf", () => {
  it("keeps the formats browsers can write and turns the rest into M4A", () => {
    expect(targetOf("nota.mp3")).toBe("mp3");
    expect(targetOf("toma.WAV")).toBe("wav");
    expect(targetOf("clase.flac")).toBe("m4a");
    expect(targetOf("nota de voz.ogg")).toBe("m4a");
    expect(targetOf("PTT-2026.opus")).toBe("m4a");
    expect(targetOf("llamada.m4a")).toBe("m4a");
    expect(targetOf("sin extension")).toBe("m4a");
  });
});

describe("outputRecipe", () => {
  it("writes mono voice at 16 kHz, and AAC at 48 kHz where its encoders work", () => {
    expect(outputRate("m4a")).toBe(48000);
    expect(outputRecipe("m4a")).toEqual({ container: "m4a", audio: { channels: 1, sampleRate: 48000, codec: "aac", bitrate: 48000 } });
    expect(outputRecipe("mp3")).toEqual({ container: "mp3", audio: { channels: 1, sampleRate: 16000, codec: "mp3", bitrate: 48000 } });
    expect(outputRecipe("wav").audio).toEqual({ channels: 1, sampleRate: 16000, codec: "pcm-s16" });
  });
});

describe("denoisedName", () => {
  it("adds the suffix before the extension", () => {
    expect(denoisedName("nota de voz.ogg", "m4a", "sin-ruido")).toBe("nota de voz-sin-ruido.m4a");
    expect(denoisedName("aula.mp3", "mp3", "sem-ruido")).toBe("aula-sem-ruido.mp3");
    expect(denoisedName("call.wav", "wav", "denoised")).toBe("call-denoised.wav");
  });
});

describe("placeOutput", () => {
  it("drops the model delay at the start", () => {
    expect(placeOutput(0, 256, 1000)).toEqual({ from: latency, to: 256, at: 0 });
    expect(placeOutput(256, 256, 1000)).toEqual({ from: 0, to: 256, at: 0 });
    expect(placeOutput(512, 256, 1000)).toEqual({ from: 0, to: 256, at: 256 });
  });

  it("stops at the length of the input", () => {
    expect(placeOutput(1024, 256, 1000)).toEqual({ from: 0, to: 232, at: 768 });
    expect(placeOutput(1536, 256, 1000)).toEqual({ from: 0, to: 0, at: 1280 });
    expect(placeOutput(0, 256, 100)).toEqual({ from: 256, to: 256, at: 0 });
  });
});

describe("stageProgress", () => {
  it("fills one bar across the three steps", () => {
    expect(stageProgress("read", 0)).toBe(0);
    expect(stageProgress("read", 1)).toBeCloseTo(0.15);
    expect(stageProgress("clean", 0.5)).toBeCloseTo(0.5);
    expect(stageProgress("save", 1)).toBe(1);
    expect(stageProgress("save", 2)).toBe(1);
    expect(stageProgress("clean", -1)).toBeCloseTo(0.15);
  });
});
