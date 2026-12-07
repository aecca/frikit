import { decodeBytes } from "~/lib/csv";
import { parseTime } from "~/lib/time";

export type SubtitleCue = {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  label?: string;
  settings?: string;
  notes?: string[];
};

export type SubtitleDoc = {
  kind: "srt" | "vtt";
  header: string;
  head: string[];
  tail: string[];
  cues: SubtitleCue[];
};

const timestamp = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?`;
const timingPattern = new RegExp(String.raw`^\s*${timestamp}\s*-->\s*${timestamp}(.*)$`);
const inlineTimestamp = /<((?:\d+:)?\d{1,2}:\d{1,2}\.\d{3})>/g;

function toMs(hours: string | undefined, minutes: string, seconds: string, fraction: string | undefined) {
  return ((Number(hours ?? 0) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number((fraction ?? "0").padEnd(3, "0"));
}

function readTiming(line: string) {
  const match = timingPattern.exec(line);
  if (!match) return null;
  const startMs = toMs(match[1], match[2], match[3], match[4]);
  const endMs = toMs(match[5], match[6], match[7], match[8]);
  return { startMs, endMs, rest: match[9].trim() };
}

export function decodeSubtitles(bytes: Uint8Array) {
  return decodeBytes(bytes);
}

function cleanLines(lines: string[]) {
  const kept = lines.map((line) => line.trimEnd());
  while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
  while (kept.length > 0 && kept[0].trim() === "") kept.shift();
  return kept.filter((line) => line.trim() !== "").join("\n");
}

function parseSrt(lines: string[], prefix: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let current: { startMs: number; endMs: number; lines: string[] } | null = null;
  const finish = () => {
    if (!current) return;
    cues.push({ id: `${prefix}-${cues.length + 1}`, startMs: current.startMs, endMs: Math.max(current.startMs, current.endMs), text: cleanLines(current.lines) });
  };
  for (const line of lines) {
    const timing = readTiming(line);
    if (timing) {
      if (current) {
        const body = current.lines;
        while (body.length > 0 && body[body.length - 1].trim() === "") body.pop();
        if (body.length > 0 && /^\s*\d+\s*$/.test(body[body.length - 1])) body.pop();
      }
      finish();
      current = { startMs: timing.startMs, endMs: timing.endMs, lines: [] };
      continue;
    }
    current?.lines.push(line);
  }
  finish();
  return cues;
}

function blockKind(first: string) {
  if (/^NOTE(?:$|[ \t])/.test(first)) return "note";
  if (/^STYLE[ \t]*$/.test(first)) return "style";
  if (/^REGION[ \t]*$/.test(first)) return "region";
  return "cue";
}

function parseVtt(text: string, prefix: string): SubtitleDoc {
  const blocks = text
    .replace(/^[ \t]+$/gm, "")
    .split(/\n{2,}/)
    .map((block) => block.replace(/^\n+|\n+$/g, ""))
    .filter((block) => block !== "");
  const doc: SubtitleDoc = { kind: "vtt", header: blocks[0]?.trimEnd() ?? "WEBVTT", head: [], tail: [], cues: [] };
  let notes: string[] = [];
  for (const block of blocks.slice(1)) {
    const lines = block.split("\n");
    const kind = blockKind(lines[0]);
    if (kind !== "cue") {
      if (doc.cues.length === 0) doc.head.push(block);
      else if (kind === "note") notes.push(block);
      continue;
    }
    const at = readTiming(lines[0]) ? 0 : readTiming(lines[1] ?? "") ? 1 : -1;
    if (at < 0) continue;
    const timing = readTiming(lines[at]);
    if (!timing) continue;
    doc.cues.push({
      id: `${prefix}-${doc.cues.length + 1}`,
      startMs: timing.startMs,
      endMs: Math.max(timing.startMs, timing.endMs),
      text: cleanLines(lines.slice(at + 1)),
      ...(at === 1 && lines[0].trim() ? { label: lines[0].trim() } : {}),
      ...(timing.rest ? { settings: timing.rest } : {}),
      ...(notes.length > 0 ? { notes } : {}),
    });
    notes = [];
  }
  doc.tail = notes;
  return doc;
}

export function parseSubtitles(raw: string, prefix = "cue"): SubtitleDoc {
  const text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  if (/^WEBVTT(?:$|[ \t\n])/.test(text)) return parseVtt(text, prefix);
  return { kind: "srt", header: "WEBVTT", head: [], tail: [], cues: parseSrt(text.split("\n"), prefix) };
}

export function parseTimeInput(text: string): number | null {
  const seconds = parseTime(text.replace(/\s/g, ""));
  return seconds === null ? null : Math.round(seconds * 1000);
}

export function formatTimestampMs(ms: number, sep: "," | "." = ","): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1000);
  const rem = safe % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(rem).padStart(3, "0")}`;
}

function shiftInline(text: string, deltaMs: number) {
  return text.replace(inlineTimestamp, (whole, value: string) => {
    const timing = readTiming(`${value} --> ${value}`);
    return timing ? `<${formatTimestampMs(Math.max(0, timing.startMs + deltaMs), ".")}>` : whole;
  });
}

export function shiftSubtitles(cues: SubtitleCue[], deltaMs: number): SubtitleCue[] {
  return cues.map((cue) => {
    const startMs = Math.max(0, cue.startMs + deltaMs);
    return { ...cue, startMs, endMs: startMs + Math.max(0, cue.endMs - cue.startMs), text: shiftInline(cue.text, deltaMs) };
  });
}

export function replaceSubtitleText(cues: SubtitleCue[], search: string, replacement: string): SubtitleCue[] {
  if (!search) return cues;
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, "gi");
  return cues.map((c) => ({ ...c, text: c.text.replace(re, () => replacement) }));
}

export function activeCues(cues: SubtitleCue[], ms: number) {
  return cues.filter((cue) => cue.startMs <= ms && ms < cue.endMs);
}

function decodeEntities(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&lrm;/g, "‎")
    .replace(/&rlm;/g, "‏")
    .replace(/&amp;/g, "&");
}

function cueBody(text: string) {
  return text
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== "")
    .join("\n");
}

function srtText(text: string) {
  return decodeEntities(cueBody(text).replace(/<\/?(?:v|c|lang|ruby|rt)(?:[ .][^>]*)?>/g, "").replace(inlineTimestamp, ""));
}

function vttText(text: string) {
  return cueBody(text)
    .replace(/-->/g, "--&gt;")
    .replace(/<(?!\/?[a-z]+(?:[ .][^<>]*)?>|\d)/gi, "&lt;");
}

export function formatSrt(cues: SubtitleCue[]): string {
  return cues
    .map((c, i) => `${i + 1}\n${formatTimestampMs(c.startMs, ",")} --> ${formatTimestampMs(c.endMs, ",")}\n${srtText(c.text)}`)
    .join("\n\n")
    .concat("\n");
}

export function formatVtt(doc: SubtitleDoc, cues: SubtitleCue[] = doc.cues): string {
  const blocks = [doc.kind === "vtt" ? doc.header : "WEBVTT", ...doc.head];
  for (const cue of cues) {
    blocks.push(...(cue.notes ?? []));
    const timing = `${formatTimestampMs(cue.startMs, ".")} --> ${formatTimestampMs(cue.endMs, ".")}${cue.settings ? ` ${cue.settings}` : ""}`;
    const label = cue.label && !cue.label.includes("-->") ? `${cue.label}\n` : "";
    blocks.push(`${label}${timing}\n${doc.kind === "vtt" ? cueBody(cue.text).replace(/-->/g, "--&gt;") : vttText(cue.text)}`);
  }
  blocks.push(...doc.tail);
  return `${blocks.join("\n\n")}\n`;
}

export function formatPlainText(cues: SubtitleCue[]): string {
  return cues
    .map((c) => decodeEntities(cueBody(c.text).replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "")).trim())
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}
