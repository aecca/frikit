import { outputName } from "~/lib/files";
import { type JsonError, locate } from "~/lib/json";

type ExcerptLine = { number: number; text: string; mark?: { start: number; end: number } };

export function errorExcerpt(text: string, error: Pick<JsonError, "offset" | "length">, width = 64): ExcerptLine[] {
  const lineStart = text.lastIndexOf("\n", error.offset - 1) + 1;
  const lineEnd = text.indexOf("\n", error.offset);
  const end = lineEnd === -1 ? text.length : lineEnd;
  const { line } = locate(text, error.offset);
  const from = Math.max(lineStart, Math.min(error.offset - Math.floor(width / 2), end - width));
  const to = Math.min(end, from + width);
  const shift = from > lineStart ? 1 : 0;
  const current: ExcerptLine = {
    number: line,
    text: (shift ? "…" : "") + text.slice(from, to) + (to < end ? "…" : ""),
    mark: {
      start: error.offset - from + shift,
      end: Math.min(to, error.offset + Math.max(1, error.length)) - from + shift,
    },
  };
  if (line === 1) return [current];
  const previous = text.slice(text.lastIndexOf("\n", lineStart - 2) + 1, lineStart - 1);
  if (previous.trim() === "") return [current];
  return [{ number: line - 1, text: previous.length > width ? `${previous.slice(0, width)}…` : previous }, current];
}

export function jsonName(source: string | null, minified: boolean, words: { file: string; formatted: string; minified: string }) {
  if (!source) return `${words.file}.json`;
  return outputName(source, "json", `-${minified ? words.minified : words.formatted}`);
}
