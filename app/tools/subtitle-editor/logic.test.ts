import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import {
  activeCues,
  decodeSubtitles,
  formatPlainText,
  formatSrt,
  formatVtt,
  parseSubtitles,
  parseTimeInput,
  replaceSubtitleText,
  shiftSubtitles,
} from "./logic";

const sampleSrt = es.tools["subtitle-editor"].ui.sample;

const styled = `WEBVTT - Capítulo 1
Kind: captions
Language: es

STYLE
::cue { color: yellow; }

REGION
id:abajo
width:40%
lines:3

NOTE Revisado por Ana

intro
00:00:01.000 --> 00:00:03.000 align:start position:10% line:0
<v Ana>Hola, ¿cómo estás?

NOTE Cambia el tono aquí

00:00:03.500 --> 00:00:05.000 region:abajo
<i>Bien</i>, gracias.

NOTE Fin
`;

describe("reading subtitle files", () => {
  it("reads SRT saved as Windows-1252 and as UTF-16 with a BOM", () => {
    const latin = Uint8Array.from([
      ...new TextEncoder().encode("1\r\n00:00:01,000 --> 00:00:03,500\r\nEl ni"),
      0xf1,
      ...new TextEncoder().encode("o comi"),
      0xf3,
      ...new TextEncoder().encode(" pi"),
      0xf1,
      ...new TextEncoder().encode("as.\r\n"),
    ]);
    expect(parseSubtitles(decodeSubtitles(latin)).cues[0].text).toBe("El niño comió piñas.");

    const text = "1\n00:00:01,000 --> 00:00:02,000\n¿Qué pasó, señor?\n";
    const utf16 = new Uint8Array(2 + text.length * 2);
    utf16.set([0xff, 0xfe]);
    for (let index = 0; index < text.length; index++) utf16[2 + index * 2] = text.charCodeAt(index);
    expect(parseSubtitles(decodeSubtitles(utf16)).cues[0].text).toBe("¿Qué pasó, señor?");

    const utf8 = new TextEncoder().encode(`﻿${text}`);
    expect(parseSubtitles(decodeSubtitles(utf8)).cues[0].text).toBe("¿Qué pasó, señor?");
  });

  it("reads SRT cues even when a blank line is missing", () => {
    const doc = parseSubtitles("1\n00:00:01,000 --> 00:00:02,000\nUno\n2\n00:00:03,000 --> 00:00:04,500\nDos\n\n3\n00:00:05,000 --> 00:00:06,000\n\n");
    expect(doc.kind).toBe("srt");
    expect(doc.cues.map((cue) => [cue.text, cue.startMs, cue.endMs])).toEqual([
      ["Uno", 1000, 2000],
      ["Dos", 3000, 4500],
      ["", 5000, 6000],
    ]);
  });

  it("keeps the sample working", () => {
    const { cues } = parseSubtitles(sampleSrt);
    expect(cues).toHaveLength(3);
    expect(cues[1].text).toBe("Aquí puedes corregir tiempos, texto o desfase\ny exportar a SRT, WebVTT o texto plano.");
  });
});

describe("typed times", () => {
  it("accepts the usual ways of writing a time", () => {
    expect(parseTimeInput("00:01:05")).toBe(65_000);
    expect(parseTimeInput("1:05")).toBe(65_000);
    expect(parseTimeInput("65")).toBe(65_000);
    expect(parseTimeInput("00:01:05,250")).toBe(65_250);
    expect(parseTimeInput("00:01:05.250")).toBe(65_250);
    expect(parseTimeInput("1:05.5")).toBe(65_500);
    expect(parseTimeInput(" 1:02:03 ")).toBe(3_723_000);
  });

  it("rejects what is not a time", () => {
    for (const text of ["", "abc", "1:75", "1:2:3:4", "-5", "00:01:65,000", "1,5,3"]) expect(parseTimeInput(text)).toBeNull();
  });
});

describe("WebVTT round trip", () => {
  it("keeps the header, STYLE, REGION and NOTE blocks, cue names and cue settings", () => {
    const doc = parseSubtitles(styled);
    expect(doc.kind).toBe("vtt");
    expect(doc.cues).toHaveLength(2);
    expect(doc.cues[0]).toMatchObject({ label: "intro", settings: "align:start position:10% line:0", text: "<v Ana>Hola, ¿cómo estás?" });
    expect(formatVtt(doc)).toBe(styled);
  });

  it("keeps everything after an edit and a shift", () => {
    const doc = parseSubtitles(styled);
    const cues = shiftSubtitles(doc.cues, 500).map((cue, index) => (index === 1 ? { ...cue, text: "<i>Muy bien</i>, gracias." } : cue));
    const out = formatVtt(doc, cues);
    expect(out).toContain("intro\n00:00:01.500 --> 00:00:03.500 align:start position:10% line:0\n<v Ana>Hola");
    expect(out).toContain("NOTE Cambia el tono aquí\n\n00:00:04.000 --> 00:00:05.500 region:abajo\n<i>Muy bien</i>, gracias.");
    expect(out.startsWith("WEBVTT - Capítulo 1\nKind: captions\nLanguage: es\n\nSTYLE\n::cue { color: yellow; }\n\nREGION\nid:abajo")).toBe(true);
  });

  it("writes SRT without the tags only WebVTT understands", () => {
    const srt = formatSrt(parseSubtitles(styled).cues);
    expect(srt).toBe("1\n00:00:01,000 --> 00:00:03,000\nHola, ¿cómo estás?\n\n2\n00:00:03,500 --> 00:00:05,000\n<i>Bien</i>, gracias.\n");
  });

  it("turns SRT into valid WebVTT", () => {
    const doc = parseSubtitles("1\n00:00:01,000 --> 00:00:02,000\nA < B --> C\n\n\n");
    expect(formatVtt(doc)).toBe("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nA &lt; B --&gt; C\n");
  });
});

describe("editing", () => {
  it("shifts cues and their karaoke times", () => {
    const doc = parseSubtitles("WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nUno <00:00:02.000>dos\n");
    const [cue] = shiftSubtitles(doc.cues, -500);
    expect(cue).toMatchObject({ startMs: 500, endMs: 3500, text: "Uno <00:00:01.500>dos" });
  });

  it("replaces text literally and exports plain text without tags", () => {
    const { cues } = parseSubtitles(styled);
    expect(replaceSubtitleText(cues, "gracias.", "$& ok")[1].text).toBe("<i>Bien</i>, $& ok");
    expect(formatPlainText(cues)).toBe("Hola, ¿cómo estás?\n\nBien, gracias.\n");
  });

  it("finds the cues shown at a moment", () => {
    const { cues } = parseSubtitles(sampleSrt);
    expect(activeCues(cues, 4_400)).toEqual([]);
    expect(activeCues(cues, 4_600).map((cue) => cue.id)).toEqual(["cue-2"]);
  });
});
