import { describe, expect, it } from "vitest";
import {
  captions,
  clock,
  downloads,
  joinText,
  languageName,
  modelFiles,
  nudgeSegmentTime,
  paragraphs,
  readTokens,
  removeSegment,
  type Segment,
  shiftSegments,
  shortClock,
  toSrt,
  toVtt,
  updateSegmentText,
  wrapLines,
} from "./logic";

const ids = { timestampBegin: 1000, eos: 2 };
const at = (seconds: number) => ids.timestampBegin + Math.round(seconds / 0.02);

describe("downloads", () => {
  it("loads the CPU runtime with the quantized model and its settings", () => {
    expect(downloads[0]).toBe("onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm");
    expect(downloads).toHaveLength(8);
    expect(Object.keys(modelFiles)).toContain("onnx/encoder_model_quantized.onnx");
    expect(Object.keys(modelFiles)).toContain("onnx/decoder_model_merged_quantized.onnx");
    expect(Object.values(modelFiles).every((path) => downloads.includes(path))).toBe(true);
  });
});

describe("readTokens", () => {
  it("splits complete segments and moves a whole window", () => {
    const tokens = [at(0), 10, 11, at(2), at(2), 12, at(5.5), ids.eos];
    expect(readTokens(tokens, ids, 30)).toEqual({
      pieces: [
        { start: 0, end: 2, tokens: [10, 11] },
        { start: 2, end: 5.5, tokens: [12] },
      ],
      advance: 30,
    });
  });

  it("drops an unfinished last segment and seeks to where it began", () => {
    const tokens = [at(0), 10, at(4), at(4), 11, 12];
    const { pieces, advance } = readTokens(tokens, ids, 30);
    expect(pieces).toEqual([{ start: 0, end: 4, tokens: [10] }]);
    expect(advance).toBe(4);
  });

  it("keeps text without timestamps until the end of the window", () => {
    expect(readTokens([10, 11, ids.eos], ids, 12)).toEqual({ pieces: [{ start: 0, end: 12, tokens: [10, 11] }], advance: 12 });
  });

  it("moves a whole window when nothing was said", () => {
    expect(readTokens([], ids, 30)).toEqual({ pieces: [], advance: 30 });
    expect(readTokens([ids.eos], ids, 30)).toEqual({ pieces: [], advance: 30 });
  });

  it("never gets stuck at the start of a window", () => {
    expect(readTokens([at(0), at(0), 10], ids, 30).advance).toBe(30);
  });

  it("does not place times past the window", () => {
    const { pieces } = readTokens([at(28), 10, at(31)], ids, 29);
    expect(pieces).toEqual([{ start: 28, end: 29, tokens: [10] }]);
  });
});

const spoken: Segment[] = [
  { start: 0, end: 2, text: " Hola,  esta es una nota." },
  { start: 2, end: 4, text: "Sirve para probar." },
  { start: 7, end: 9, text: "Después de una pausa." },
  { start: 9, end: 9.5, text: "  " },
];

describe("paragraphs", () => {
  it("joins segments and starts a new paragraph after a pause", () => {
    expect(paragraphs(spoken)).toEqual(["Hola, esta es una nota. Sirve para probar.", "Después de una pausa."]);
    expect(joinText(spoken)).toBe("Hola, esta es una nota. Sirve para probar.\n\nDespués de una pausa.");
  });

  it("breaks long paragraphs at the end of a sentence", () => {
    const sentence = `${"palabra ".repeat(40).trim()}.`;
    const long = Array.from({ length: 3 }, (_, index) => ({ start: index * 5, end: index * 5 + 5, text: sentence }));
    expect(paragraphs(long)).toHaveLength(2);
    const unfinished = long.map((segment) => ({ ...segment, text: segment.text.slice(0, -1) }));
    expect(paragraphs(unfinished)).toHaveLength(1);
  });

  it("gives nothing for silence", () => {
    expect(paragraphs([])).toEqual([]);
    expect(joinText([{ start: 0, end: 1, text: " " }])).toBe("");
  });
});

describe("captions", () => {
  it("wraps lines at the given width", () => {
    expect(wrapLines("uno dos tres cuatro", 8)).toEqual(["uno dos", "tres", "cuatro"]);
    expect(wrapLines("  ", 8)).toEqual([]);
    expect(wrapLines("palabramuylarga corta", 8)).toEqual(["palabramuylarga", "corta"]);
  });

  it("splits long segments into two-line cues sharing the time by length", () => {
    const text = "a".repeat(40) + " " + "b".repeat(40) + " " + "c".repeat(40);
    const cues = captions([{ start: 10, end: 16, text }]);
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe(`${"a".repeat(40)}\n${"b".repeat(40)}`);
    expect(cues[0].start).toBe(10);
    expect(cues[0].end).toBeCloseTo(14, 1);
    expect(cues[1]).toMatchObject({ start: cues[0].end, end: 16, text: "c".repeat(40) });
  });

  it("formats times for SRT and VTT", () => {
    expect(clock(0, ",")).toBe("00:00:00,000");
    expect(clock(3723.4567, ".")).toBe("01:02:03.457");
    expect(clock(-1, ",")).toBe("00:00:00,000");
  });

  it("writes SRT and VTT files", () => {
    const segments = spoken.slice(0, 2);
    expect(toSrt(segments)).toBe(
      "1\n00:00:00,000 --> 00:00:02,000\nHola, esta es una nota.\n\n2\n00:00:02,000 --> 00:00:04,000\nSirve para probar.\n",
    );
    expect(toVtt(segments)).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHola, esta es una nota.\n\n00:00:02.000 --> 00:00:04.000\nSirve para probar.\n",
    );
    expect(toVtt([])).toBe("WEBVTT\n");
  });

  it("edits subtitle segment text, timestamps, global shifts, and removals", () => {
    const base: Segment[] = [
      { start: 0.5, end: 2.0, text: "Hola mundo" },
      { start: 2.5, end: 4.0, text: "Prueba dos" },
    ];
    expect(shortClock(65.44)).toBe("01:05.4");
    expect(shortClock(3661.2)).toBe("01:01:01.2");

    const edited = updateSegmentText(base, 0, "Hola Frikit");
    expect(edited[0].text).toBe("Hola Frikit");

    const nudged = nudgeSegmentTime(edited, 0, "end", 0.5);
    expect(nudged[0].end).toBe(2.5);
    const clamped = nudgeSegmentTime(edited, 0, "start", 5);
    expect(clamped[0].start).toBeCloseTo(1.9, 2);

    const shifted = shiftSegments(base, 0.2);
    expect(shifted[0]).toMatchObject({ start: 0.7, end: 2.2 });
    expect(shifted[1]).toMatchObject({ start: 2.7, end: 4.2 });

    expect(removeSegment(base, 0)).toHaveLength(1);
  });
});

describe("languageName", () => {
  it("names the detected language in each language", () => {
    expect(languageName("es", "es")).toBe("Español");
    expect(languageName("en", "pt")).toBe("Inglês");
    expect(languageName("pt", "en")).toBe("Portuguese");
  });
});
