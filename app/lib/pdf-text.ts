import { PDFDocument, type PDFFont, StandardFonts } from "pdf-lib";
import { textWidth } from "./pdf-edit";

const replacements: Record<string, string> = {
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2212": "-",
  "\u2002": " ",
  "\u2003": " ",
  "\u2004": " ",
  "\u2005": " ",
  "\u2006": " ",
  "\u2007": " ",
  "\u2008": " ",
  "\u2009": " ",
  "\u200A": " ",
  "\u202F": " ",
  "\u205F": " ",
  "\u3000": " ",
  "\u200B": "",
  "\u200C": "",
  "\u200D": "",
  "\u200E": "",
  "\u200F": "",
  "\u2060": "",
  "\uFEFF": "",
};

export function charsetOf(font: PDFFont): ReadonlySet<number> {
  return new Set(font.getCharacterSet());
}

let helvetica: Promise<ReadonlySet<number>> | null = null;

export function standardCharset() {
  helvetica ??= PDFDocument.create()
    .then((document) => document.embedFont(StandardFonts.Helvetica))
    .then(charsetOf);
  return helvetica;
}

export function printableText(text: string, charset: ReadonlySet<number>) {
  let result = "";
  for (const character of text.normalize("NFC")) {
    const code = character.codePointAt(0) ?? 0;
    if (character === "\n") {
      result += "\n";
    } else if (charset.has(code)) {
      result += character;
    } else if (character === "\t" || character === "\r") {
      result += " ";
    } else if (character in replacements) {
      result += replacements[character];
    } else {
      const bare = character.normalize("NFD").replace(/\p{M}/gu, "");
      result += bare && [...bare].every((part) => charset.has(part.codePointAt(0) ?? 0)) ? bare : "?";
    }
  }
  return result;
}

export function canPrint(text: string, charset: ReadonlySet<number>) {
  return [...text.normalize("NFC")].every((character) => charset.has(character.codePointAt(0) ?? 0) || character in replacements);
}

export function lostCharacters(text: string, charset: ReadonlySet<number>) {
  const lost = new Set<string>();
  for (const character of text.normalize("NFC")) {
    if (!/\s/u.test(character) && !canPrint(character, charset)) lost.add(character);
  }
  return [...lost];
}

function breakWord(word: string, font: PDFFont, size: number, width: number) {
  const pieces: string[] = [];
  let current = "";
  for (const character of word) {
    if (current && textWidth(font, current + character, size) > width) {
      pieces.push(current);
      current = character;
    } else current += character;
  }
  if (current) pieces.push(current);
  return pieces;
}

export function wrapText(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (textWidth(font, candidate, size) <= width) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (textWidth(font, word, size) <= width) {
      current = word;
      continue;
    }
    const pieces = breakWord(word, font, size, width);
    lines.push(...pieces.slice(0, -1));
    current = pieces.at(-1) ?? "";
  }
  if (current) lines.push(current);
  return lines;
}
