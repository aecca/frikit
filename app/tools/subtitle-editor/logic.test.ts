import { describe, expect, it } from "vitest";
import {
  formatPlainText,
  formatSrt,
  formatVtt,
  parseSubtitles,
  replaceSubtitleText,
  sampleSrt,
  shiftSubtitles,
} from "./logic";

describe("subtitle-editor SRT/VTT logic", () => {
  it("parses SRT & WebVTT cues, shifts timestamps by ±ms, replaces text, and converts cleanly", () => {
    const cues = parseSubtitles(sampleSrt);
    expect(cues).toHaveLength(3);
    expect(cues[0].startMs).toBe(1000);
    expect(cues[0].endMs).toBe(4200);

    const shifted = shiftSubtitles(cues, 1500);
    expect(shifted[0].startMs).toBe(2500);
    expect(shifted[0].endMs).toBe(5700);

    const vtt = formatVtt(shifted);
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    expect(vtt).toContain("00:00:02.500 --> 00:00:05.700");
    expect(parseSubtitles(vtt)).toHaveLength(3);

    const replaced = replaceSubtitleText(cues, "video", "clip");
    expect(replaced[0].text).toContain("clip");
    expect(formatSrt(replaced)).toContain("00:00:01,000 --> 00:00:04,200");
    expect(formatPlainText(cues)).toContain("Bienvenidos");
  });
});
