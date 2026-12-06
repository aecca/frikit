import { describe, expect, it } from "vitest";
import { formatJson } from "~/lib/json";
import { errorExcerpt, jsonName } from "./logic";

function problemOf(text: string) {
  const result = formatJson(text, "two");
  if (result.valid) throw new Error(`Expected an error for ${text}`);
  return result.error;
}

describe("errorExcerpt", () => {
  it("shows the line before and marks the problem", () => {
    const text = '{\n  "a": 1\n  "b": 2\n}';
    expect(errorExcerpt(text, problemOf(text))).toEqual([
      { number: 2, text: '  "a": 1' },
      { number: 3, text: '  "b": 2', mark: { start: 2, end: 5 } },
    ]);
  });

  it("shows only part of a very long line", () => {
    const text = `[${"1,".repeat(500)}x]`;
    const error = problemOf(text);
    const [line] = errorExcerpt(text, error, 20);
    expect(line.text).toBe("…1,1,1,1,1,1,1,1,1,x]");
    expect(line.text.slice(line.mark?.start, line.mark?.end)).toBe("x");
  });

  it("marks the end of the line when the problem is a line break", () => {
    const text = '["abc\n"]';
    const [line] = errorExcerpt(text, problemOf(text));
    expect(line).toEqual({ number: 1, text: '["abc', mark: { start: 5, end: 5 } });
  });
});

describe("jsonName", () => {
  const words = { file: "datos", formatted: "formateado", minified: "minificado" };

  it("keeps the file's name and says what changed", () => {
    expect(jsonName("pedidos.json", false, words)).toBe("pedidos-formateado.json");
    expect(jsonName("pedidos.JSON", true, words)).toBe("pedidos-minificado.json");
    expect(jsonName("respuesta.txt", false, words)).toBe("respuesta.json");
  });

  it("names pasted text", () => {
    expect(jsonName(null, true, words)).toBe("datos.json");
  });
});
