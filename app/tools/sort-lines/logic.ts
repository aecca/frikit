import { type RandomInt, secureRandomInt, shuffle } from "~/lib/random";

export type SortOrder = "az" | "za" | "random" | "none";

export type SortOptions = {
  order: SortOrder;
  removeDuplicates: boolean;
  removeEmpty: boolean;
  ignoreCase: boolean;
};

export const sortOrders: SortOrder[] = ["az", "za", "random", "none"];

function withoutDuplicates(lines: string[], locale: string, ignoreCase: boolean) {
  const duplicate = new Set<number>();
  if (ignoreCase) {
    const same = new Intl.Collator(locale, { sensitivity: "base" }).compare;
    const order = lines
      .map((_, index) => index)
      .filter((index) => lines[index] !== "")
      .sort((a, b) => same(lines[a], lines[b]) || a - b);
    for (let position = 1; position < order.length; position++) {
      if (same(lines[order[position - 1]], lines[order[position]]) === 0) duplicate.add(order[position]);
    }
  } else {
    const seen = new Set<string>();
    lines.forEach((line, index) => {
      if (line === "") return;
      const key = line.normalize("NFC");
      if (seen.has(key)) duplicate.add(index);
      else seen.add(key);
    });
  }
  return { lines: lines.filter((_, index) => !duplicate.has(index)), removed: duplicate.size };
}

export function sortLines(text: string, options: SortOptions, locale: string, randomInt: RandomInt = secureRandomInt) {
  const lineEnd = text.includes("\r\n") ? "\r\n" : "\n";
  let lines = text === "" ? [] : text.split(/\r\n|\r|\n/).map((line) => line.trim());
  const trailingBreak = lines.length > 1 && lines[lines.length - 1] === "";
  if (trailingBreak) lines.pop();
  let empty = 0;
  let duplicates = 0;
  if (options.removeEmpty) {
    const kept = lines.filter((line) => line !== "");
    empty = lines.length - kept.length;
    lines = kept;
  }
  if (options.removeDuplicates) {
    const result = withoutDuplicates(lines, locale, options.ignoreCase);
    lines = result.lines;
    duplicates = result.removed;
  }
  if (options.order === "az" || options.order === "za") {
    const compare = new Intl.Collator(locale, {
      numeric: true,
      sensitivity: options.ignoreCase ? "base" : "variant",
    }).compare;
    const direction = options.order === "az" ? 1 : -1;
    lines = [...lines].sort((a, b) => compare(a, b) * direction);
  } else if (options.order === "random") {
    lines = shuffle(lines, randomInt);
  }
  const joined = lines.join(lineEnd);
  return {
    text: trailingBreak && lines.length > 0 ? joined + lineEnd : joined,
    lines: lines.length,
    duplicates,
    empty,
  };
}
