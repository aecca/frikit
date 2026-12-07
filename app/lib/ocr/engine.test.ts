import { describe, expect, it } from "vitest";
import { composeSpans, composeText, type Line, normalizeLines } from "./engine";

function line(text: string, left: number, top: number, width: number, height = 20): Line {
  return {
    text,
    box: [
      [left, top],
      [left + width, top],
      [left + width, top + height],
      [left, top + height],
    ],
  };
}

function placed(lines: Line[]) {
  const { text, spans } = composeSpans(lines);
  return spans.map((span) => (span ? text.slice(span.start, span.end) : undefined));
}

describe("composeSpans", () => {
  it("says where every line ends up in the page text", () => {
    const lines = [
      line("Después de casi cinco años de obras,", 0, 0, 360),
      line("Los vecinos de los barrios del norte", 420, 0, 380),
      line("la municipalidad confirmó que la", 0, 30, 360),
      line("celebraron la noticia.", 420, 30, 220),
    ];
    const { text } = composeSpans(lines);
    expect(text).toBe(composeText(lines));
    expect(placed(lines)).toEqual(lines.map((item) => item.text));
  });

  it("marks the line that lost its hyphen when a word is joined", () => {
    const lines = [line("la municipalidad confirmó la inaugu-", 0, 0, 360), line("ración del metro en marzo.", 0, 30, 260)];
    const { text, spans } = composeSpans(lines);
    expect(text).toBe("la municipalidad confirmó la inauguración del metro en marzo.");
    expect(spans[0]).toMatchObject({ hyphen: true });
    expect(placed(lines)).toEqual(["la municipalidad confirmó la inaugu", "ración del metro en marzo."]);
  });

  it("keeps the cleaned text of each line and skips empty ones", () => {
    const lines = [line("  Total　 S/  87,3o ", 0, 0, 200), line("   ", 0, 30, 100), line("Gracias", 0, 60, 80)];
    expect(placed(lines)).toEqual(["Total S/ 87,30", undefined, "Gracias"]);
  });

  it("hands the spans to the boxes of the same lines", () => {
    const lines = [line("Fecha: 04/12/2026", 0, 0, 170), line("Hora: 19:42", 0, 30, 110)];
    const { spans } = composeSpans(lines);
    const boxes = normalizeLines(lines, 400, 100, spans);
    expect(boxes.map((box) => box.span)).toEqual(spans);
  });
});
