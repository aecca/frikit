const wordPattern = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*/gu;
const letterOrNumber = /[\p{L}\p{N}]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

export type TextStats = {
  characters: number;
  charactersWithoutSpaces: number;
  words: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  readingSeconds: number;
};

export const wordsPerMinute = 200;

export function countText(text: string): TextStats {
  let characters = 0;
  let charactersWithoutSpaces = 0;
  for (const { segment } of graphemes.segment(text)) {
    characters++;
    if (!/^\s+$/u.test(segment)) charactersWithoutSpaces++;
  }
  const words = text.match(wordPattern)?.length ?? 0;
  return {
    characters,
    charactersWithoutSpaces,
    words,
    sentences: Array.from(sentences.segment(text)).filter(({ segment }) => letterOrNumber.test(segment)).length,
    paragraphs: text.split(/\n\s*\n/).filter((part) => part.trim() !== "").length,
    lines: text === "" ? 0 : text.split(/\r\n|\r|\n/).length,
    readingSeconds: Math.round((words / wordsPerMinute) * 60),
  };
}
