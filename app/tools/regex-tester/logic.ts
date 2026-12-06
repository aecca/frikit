export const flagOptions = ["g", "i", "m", "s", "u", "y"] as const;

export type Flag = (typeof flagOptions)[number];

export const matchLimit = 10_000;

export const timeLimit = 2000;

export type Job = { pattern: string; flags: string; text: string; replacement: string | null };

export type Match = { index: number; text: string; groups: (string | null)[] };

export type Outcome = { matches: Match[]; limited: boolean; replaced: string | null };

export const problems = [
  "unterminatedGroup",
  "unmatchedParenthesis",
  "unterminatedClass",
  "nothingToRepeat",
  "loneBrace",
  "quantifierOrder",
  "classRangeOrder",
  "invalidGroup",
  "groupName",
  "duplicateName",
  "namedReference",
  "escape",
  "trailingBackslash",
  "tooLarge",
  "other",
] as const;

export type Problem = (typeof problems)[number];

const engineMessages: [string, Problem][] = [
  ["Unterminated group", "unterminatedGroup"],
  ["Unmatched ')'", "unmatchedParenthesis"],
  ["Unterminated character class", "unterminatedClass"],
  ["Nothing to repeat", "nothingToRepeat"],
  ["Lone quantifier brackets", "loneBrace"],
  ["Incomplete quantifier", "loneBrace"],
  ["numbers out of order", "quantifierOrder"],
  ["Range out of order", "classRangeOrder"],
  ["Invalid capture group name", "groupName"],
  ["Duplicate capture group name", "duplicateName"],
  ["Invalid named reference", "namedReference"],
  ["Invalid named capture referenced", "namedReference"],
  ["Invalid group", "invalidGroup"],
  ["\\ at end of pattern", "trailingBackslash"],
  ["escape", "escape"],
  ["Invalid property name", "escape"],
  ["too large", "tooLarge"],
];

export function problemOf(message: string): Problem {
  const reason = message.slice(message.lastIndexOf(": ") + 1).toLowerCase();
  return engineMessages.find(([text]) => reason.includes(text.toLowerCase()))?.[1] ?? "other";
}

export function compile(pattern: string, flags: string): { regex: RegExp } | { problem: Problem; message: string } {
  try {
    return { regex: new RegExp(pattern, flags) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { problem: problemOf(message), message };
  }
}

export function isFlags(text: string) {
  return /^[dgimsuvy]*$/.test(text) && new Set(text).size === text.length && !(text.includes("u") && text.includes("v"));
}

export function sortFlags(flags: Iterable<string>) {
  return [...new Set(flags)].sort((first, second) => "dgimsuvy".indexOf(first) - "dgimsuvy".indexOf(second)).join("");
}

export function readLiteral(text: string): { pattern: string; flags: string } | null {
  const match = /^\/(.+)\/([a-z]*)$/s.exec(text.trim());
  if (!match || !isFlags(match[2])) return null;
  return { pattern: match[1], flags: sortFlags(match[2]) };
}

export function captureNames(pattern: string): (string | null)[] {
  const names: (string | null)[] = [];
  let inClass = false;
  for (let index = 0; index < pattern.length; index++) {
    const character = pattern[index];
    if (character === "\\") {
      index++;
    } else if (inClass) {
      if (character === "]") inClass = false;
    } else if (character === "[") {
      inClass = true;
    } else if (character === "(") {
      if (pattern[index + 1] !== "?") {
        names.push(null);
      } else {
        const named = /^\?<([^>=!][^>]*)>/.exec(pattern.slice(index + 1));
        if (named) names.push(named[1]);
      }
    }
  }
  return names;
}

function toMatch(found: RegExpExecArray | RegExpMatchArray): Match {
  return { index: found.index ?? 0, text: found[0], groups: found.slice(1).map((group) => group ?? null) };
}

export function runRegex({ pattern, flags, text, replacement }: Job): Outcome {
  const regex = new RegExp(pattern, flags);
  const matches: Match[] = [];
  let limited = false;
  if (regex.global) {
    for (const found of text.matchAll(regex)) {
      if (matches.length === matchLimit) {
        limited = true;
        break;
      }
      matches.push(toMatch(found));
    }
  } else {
    const found = regex.exec(text);
    if (found) matches.push(toMatch(found));
  }
  return { matches, limited, replaced: replacement === null ? null : text.replace(new RegExp(pattern, flags), replacement) };
}

export type Piece = { text: string; match: number | null };

export function highlight(text: string, matches: readonly Match[]): Piece[] {
  const pieces: Piece[] = [];
  let position = 0;
  matches.forEach((match, number) => {
    if (!match.text || match.index < position) return;
    if (match.index > position) pieces.push({ text: text.slice(position, match.index), match: null });
    pieces.push({ text: match.text, match: number });
    position = match.index + match.text.length;
  });
  if (position < text.length) pieces.push({ text: text.slice(position), match: null });
  return pieces;
}
