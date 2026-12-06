import type { Lang } from "~/lib/paths";

export type Choice = "auto" | "es" | "pt" | "en";
export type Segment = { start: number; end: number; text: string };
type Piece = { start: number; end: number; tokens: number[] };
export type Format = "txt" | "srt" | "vtt";

export const choices: Choice[] = ["auto", "es", "pt", "en"];
export const formats: Format[] = ["txt", "srt", "vtt"];
export const windowLength = 30;

const secondsPerStep = 0.02;
const paragraphPause = 2;
const paragraphLength = 600;
const runtime = "onnxruntime-web@1.31.1";
const config = "whisper-base-timestamped@608c49e";
const weights = "whisper-base-timestamped-onnx@608c49e";

export const runtimeFiles = { glue: `${runtime}/ort-wasm-simd-threaded.mjs`, binary: `${runtime}/ort-wasm-simd-threaded.wasm` };

export const modelFiles: Record<string, string> = {
  "config.json": `${config}/config.json`,
  "generation_config.json": `${config}/generation_config.json`,
  "preprocessor_config.json": `${config}/preprocessor_config.json`,
  "tokenizer.json": `${config}/tokenizer.json`,
  "tokenizer_config.json": `${config}/tokenizer_config.json`,
  "onnx/encoder_model_quantized.onnx": `${weights}/encoder_model_quantized.onnx`,
  "onnx/decoder_model_merged_quantized.onnx": `${weights}/decoder_model_merged_quantized.onnx`,
};

export const downloads = [runtimeFiles.binary, ...Object.values(modelFiles)];

export function readTokens(
  generated: number[],
  { timestampBegin, eos }: { timestampBegin: number; eos: number },
  length: number,
): { pieces: Piece[]; advance: number } {
  const tokens = generated.at(-1) === eos ? generated.slice(0, -1) : generated;
  if (tokens.length === 0) return { pieces: [], advance: length };
  const stamp = tokens.map((token) => token >= timestampBegin);
  const time = (token: number) => Math.min(length, (token - timestampBegin) * secondsPerStep);
  const singleEnding = tokens.length >= 2 && stamp[tokens.length - 1] && !stamp[tokens.length - 2];
  const boundaries: number[] = [];
  for (let index = 0; index < tokens.length - 1; index += 1) {
    if (stamp[index] && stamp[index + 1]) boundaries.push(index + 1);
  }
  let kept = tokens;
  let advance = length;
  if (boundaries.length > 0 && !singleEnding) {
    const last = boundaries[boundaries.length - 1];
    kept = tokens.slice(0, last);
    advance = time(tokens[last - 1]);
    if (advance <= 0) {
      kept = tokens;
      advance = length;
    }
  }
  const pieces: Piece[] = [];
  let current: { start: number; tokens: number[] } | null = null;
  for (const token of kept) {
    if (token < timestampBegin) {
      current ??= { start: 0, tokens: [] };
      current.tokens.push(token);
      continue;
    }
    if (current && current.tokens.length > 0) {
      pieces.push({ start: current.start, end: Math.max(current.start, time(token)), tokens: current.tokens });
      current = null;
    } else {
      current = { start: time(token), tokens: [] };
    }
  }
  if (current && current.tokens.length > 0) pieces.push({ start: current.start, end: length, tokens: current.tokens });
  return { pieces, advance };
}

export function paragraphs(segments: Segment[]) {
  const result: string[] = [];
  let current = "";
  let previous: Segment | null = null;
  for (const segment of segments) {
    const text = segment.text.trim().replace(/\s+/g, " ");
    if (!text) continue;
    const paused = previous !== null && segment.start - previous.end >= paragraphPause;
    const long = current.length >= paragraphLength && /[.!?…]["»”)]?$/.test(current);
    if (current && (paused || long)) {
      result.push(current);
      current = "";
    }
    current = current ? `${current} ${text}` : text;
    previous = segment;
  }
  if (current) result.push(current);
  return result;
}

export function joinText(segments: Segment[]) {
  return paragraphs(segments).join("\n\n");
}

export function wrapLines(text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function captions(segments: Segment[], width = 42, height = 2) {
  const result: Segment[] = [];
  for (const segment of segments) {
    const lines = wrapLines(segment.text, width);
    if (lines.length === 0) continue;
    const groups: string[][] = [];
    for (let index = 0; index < lines.length; index += height) groups.push(lines.slice(index, index + height));
    const total = groups.reduce((sum, group) => sum + group.join(" ").length, 0);
    let start = segment.start;
    let used = 0;
    groups.forEach((group, index) => {
      used += group.join(" ").length;
      const end = index === groups.length - 1 ? segment.end : segment.start + ((segment.end - segment.start) * used) / total;
      result.push({ start, end, text: group.join("\n") });
      start = end;
    });
  }
  return result;
}

export function clock(seconds: number, separator: "," | ".") {
  const total = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const rest = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(rest)}${separator}${pad(millis, 3)}`;
}

export function shortClock(seconds: number) {
  const total = Math.max(0, Math.round(seconds * 10));
  const hours = Math.floor(total / 36000);
  const minutes = Math.floor((total % 36000) / 600);
  const secs = Math.floor((total % 600) / 10);
  const tenths = total % 10;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${tenths}` : `${pad(minutes)}:${pad(secs)}.${tenths}`;
}

export function updateSegmentText(segments: Segment[], index: number, text: string): Segment[] {
  return segments.map((segment, i) => (i === index ? { ...segment, text } : segment));
}

export function nudgeSegmentTime(segments: Segment[], index: number, edge: "start" | "end", delta: number): Segment[] {
  return segments.map((segment, i) => {
    if (i !== index) return segment;
    if (edge === "start") {
      const start = Math.max(0, Math.min(segment.end - 0.1, Number((segment.start + delta).toFixed(2))));
      return { ...segment, start };
    }
    const end = Math.max(segment.start + 0.1, Number((segment.end + delta).toFixed(2)));
    return { ...segment, end };
  });
}

export function shiftSegments(segments: Segment[], delta: number): Segment[] {
  return segments.map((segment) => {
    const start = Math.max(0, Number((segment.start + delta).toFixed(2)));
    const duration = Math.max(0.1, segment.end - segment.start);
    const end = Math.max(start + 0.1, Number((segment.end + delta).toFixed(2)));
    return { ...segment, start, end: start === 0 && delta < 0 ? Number(duration.toFixed(2)) : end };
  });
}

export function removeSegment(segments: Segment[], index: number): Segment[] {
  return segments.filter((_, i) => i !== index);
}

export function toSrt(segments: Segment[]) {
  return captions(segments)
    .map((cue, index) => `${index + 1}\n${clock(cue.start, ",")} --> ${clock(cue.end, ",")}\n${cue.text}\n`)
    .join("\n");
}

export function toVtt(segments: Segment[]) {
  const cues = captions(segments).map((cue) => `${clock(cue.start, ".")} --> ${clock(cue.end, ".")}\n${cue.text}\n`);
  return ["WEBVTT\n", ...cues].join("\n");
}

export function transcriptFile(segments: Segment[], format: Format) {
  if (format === "txt") return new Blob([`${joinText(segments)}\n`], { type: "text/plain;charset=utf-8" });
  if (format === "srt") return new Blob([toSrt(segments)], { type: "application/x-subrip;charset=utf-8" });
  return new Blob([toVtt(segments)], { type: "text/vtt;charset=utf-8" });
}

export function languageName(code: string, lang: Lang) {
  try {
    const name = new Intl.DisplayNames([lang], { type: "language" }).of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
  } catch {
    return code;
  }
}
