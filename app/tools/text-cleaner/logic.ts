export type CleanOption = "spaces" | "emptyLines" | "brokenLines" | "lineBreaks" | "accents" | "emojis";

export type CleanOptions = Record<CleanOption, boolean>;

export type CleanCounts = Record<CleanOption, number>;

export const cleanOptions: CleanOption[] = ["spaces", "emptyLines", "brokenLines", "lineBreaks", "accents", "emojis"];

export const defaultCleanOptions: CleanOptions = {
  spaces: true,
  emptyLines: true,
  brokenLines: true,
  lineBreaks: false,
  accents: false,
  emojis: false,
};

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const emoji = /\p{Emoji_Presentation}|️|⃣/u;
const space = /^\s$/u;
const closingMark = /^[.,;:!?…)\]}»”’"']$/u;
const accentedLetter = /\p{Script=Latin}[̀-ͯ]*/gu;
const spaceRun = /[\t\p{Zs}]+/gu;
const invisibleSpace = /[​﻿]/g;
const sentenceEnd = /[.!?…:]["'”’»)\]]*$/u;
const listItem = /^(?:[-–•·*▪◦‣○●■□►▸➢→>+]\s|—|\(?(?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z]|[ivxIVX]{1,5})[.)]\s)/u;
const hyphenEnd = /\p{L}[-­‐]$/u;
const lowercaseStart = /^\p{Ll}/u;
const lowercaseAfterOpening = /^[¿¡"'“‘«(\[]*\p{Ll}/u;
const punctuation = /[.,;:!?…]/u;
const minWrapWidth = 30;

type Break = "keep" | "hyphen" | "join" | "maybe";

function length(text: string) {
  return Array.from(text).length;
}

function isBlank(line: string) {
  return line.trim() === "";
}

function isAllCaps(line: string) {
  return /\p{Lu}.*\p{Lu}/su.test(line) && !/\p{Ll}/u.test(line);
}

function removeEmojis(line: string) {
  const kept: string[] = [];
  let count = 0;
  let removed = false;
  for (const { segment } of graphemes.segment(line)) {
    if (emoji.test(segment)) {
      count++;
      removed = true;
      continue;
    }
    if (removed) {
      removed = false;
      const before = kept.at(-1);
      if ((before === undefined || space.test(before)) && space.test(segment)) continue;
      if (before !== undefined && space.test(before) && closingMark.test(segment)) kept.pop();
    }
    kept.push(segment);
  }
  if (removed && kept.length > 0 && space.test(kept[kept.length - 1])) kept.pop();
  return { text: kept.join(""), count };
}

function removeAccents(line: string) {
  let count = 0;
  const text = line.replace(accentedLetter, (letter) => {
    const decomposed = letter.normalize("NFD");
    if (decomposed.length === 1) return letter;
    const base = decomposed[0];
    if ((base === "n" || base === "N") && decomposed.includes("̃")) return letter;
    count++;
    return base;
  });
  return { text, count };
}

function tidySpaces(line: string) {
  let count = 0;
  const visible = line.replace(invisibleSpace, () => {
    count++;
    return "";
  });
  const text = visible.replace(spaceRun, (run: string, offset: number) => {
    if (offset === 0 || offset + run.length === visible.length) {
      count += run.length;
      return "";
    }
    if (run.length === 1) return run;
    count += run.length - 1;
    return " ";
  });
  return { text, count };
}

function dropEmptyLines(lines: string[]) {
  const kept: string[] = [];
  let removed = 0;
  for (const line of lines) {
    if (isBlank(line) && (kept.length === 0 || isBlank(kept[kept.length - 1]))) {
      removed++;
      continue;
    }
    kept.push(line);
  }
  while (kept.length > 0 && isBlank(kept[kept.length - 1])) {
    kept.pop();
    removed++;
  }
  return { lines: kept, removed };
}

function classify(line: string, next: string, width: number): Break {
  const left = line.trimEnd();
  const right = next.trimStart();
  if (listItem.test(right)) return "keep";
  if (hyphenEnd.test(left) && lowercaseStart.test(right)) return "hyphen";
  if (width < minWrapWidth || sentenceEnd.test(left) || isAllCaps(left) || isAllCaps(right)) return "keep";
  const nextWord = right.split(/\s/u, 1)[0];
  if (length(left) + 1 + length(nextWord) <= width * 0.9) return "keep";
  return lowercaseAfterOpening.test(right) ? "join" : "maybe";
}

function joinBlock(block: string[]) {
  const width = block.reduce((widest, line) => Math.max(widest, length(line.trim())), 0);
  const breaks = block.slice(1).map((next, index) => classify(block[index], next, width));
  const prose = punctuation.test(block.join(" "));
  const wrapped = breaks.some((kind) => kind === "hyphen" || (kind === "join" && prose));
  const lines = [block[0]];
  let joined = 0;
  breaks.forEach((kind, index) => {
    const next = block[index + 1];
    const last = lines.length - 1;
    if (kind === "hyphen") {
      lines[last] = lines[last].trimEnd().slice(0, -1) + next.trimStart();
      joined++;
    } else if (prose && (kind === "join" || (kind === "maybe" && wrapped))) {
      lines[last] = `${lines[last].trimEnd()} ${next.trimStart()}`;
      joined++;
    } else {
      lines.push(next);
    }
  });
  return { lines, joined };
}

function joinBrokenLines(lines: string[]) {
  const result: string[] = [];
  let joined = 0;
  let start = 0;
  while (start < lines.length) {
    if (isBlank(lines[start])) {
      result.push(lines[start]);
      start++;
      continue;
    }
    let end = start;
    while (end < lines.length && !isBlank(lines[end])) end++;
    const block = joinBlock(lines.slice(start, end));
    result.push(...block.lines);
    joined += block.joined;
    start = end;
  }
  return { lines: result, joined };
}

function joinAllLines(lines: string[]) {
  return lines.reduce((text, line) => {
    if (isBlank(line)) return text;
    return text === "" ? line : `${text.trimEnd()} ${line.trimStart()}`;
  }, "");
}

export function cleanText(input: string, options: CleanOptions) {
  const counts: CleanCounts = { spaces: 0, emptyLines: 0, brokenLines: 0, lineBreaks: 0, accents: 0, emojis: 0 };
  const lineEnd = input.includes("\r\n") ? "\r\n" : "\n";
  let lines = input.split(/\r\n|\r|\n/);
  const each = (option: CleanOption, change: (line: string) => { text: string; count: number }) => {
    lines = lines.map((line) => {
      const result = change(line);
      counts[option] += result.count;
      return result.text;
    });
  };
  if (options.emojis) each("emojis", removeEmojis);
  if (options.accents) each("accents", removeAccents);
  if (options.spaces) each("spaces", tidySpaces);
  if (options.emptyLines && !options.lineBreaks) {
    const result = dropEmptyLines(lines);
    lines = result.lines;
    counts.emptyLines = result.removed;
  }
  if (options.brokenLines) {
    const result = joinBrokenLines(lines);
    lines = result.lines;
    counts.brokenLines = result.joined;
  }
  if (options.lineBreaks) {
    counts.lineBreaks = Math.max(0, lines.length - 1);
    lines = [joinAllLines(lines)];
  }
  return { text: lines.join(lineEnd), counts };
}
