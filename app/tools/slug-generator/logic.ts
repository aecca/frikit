import type { Lang } from "~/lib/paths";

export type SlugOptions = { lang: Lang; removeShort: boolean; maxLength: number | null };

export const lengthRange = { min: 1, max: 500 };

const letters: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", ł: "l", þ: "th", ı: "i" };

const cyrillic: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  є: "ye",
  і: "i",
  ї: "yi",
  ґ: "g",
  ў: "u",
  ђ: "dj",
  ј: "j",
  љ: "lj",
  њ: "nj",
  ћ: "c",
  џ: "dz",
  ѓ: "gj",
  ќ: "kj",
  ѕ: "dz",
};

const greek: Record<string, string> = {
  α: "a",
  β: "v",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: "i",
  θ: "th",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "x",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  ς: "s",
  τ: "t",
  υ: "y",
  φ: "f",
  χ: "ch",
  ψ: "ps",
  ω: "o",
  ου: "ou",
  αυ: "av",
  ευ: "ev",
  γγ: "ng",
};

const conjunctions: Record<Lang, string> = { es: "y", pt: "e", en: "and" };

const shortWords: Record<Lang, Set<string>> = {
  es: new Set("a al con de del e el en la las lo los o para por sin u un una unas unos y".split(" ")),
  pt: new Set("a ao aos as com da das de do dos e em na nas no nos o os ou para pela pelas pelo pelos por um uma umas uns".split(" ")),
  en: new Set("a an and as at by for from in into of on or the to with".split(" ")),
};

const abbreviation = /(?<![\p{L}\p{N}])(?:\p{L}(?:\.\p{L})+\.?|\p{L}\.(?: \p{L}\.)+)(?![\p{L}\p{N}])/gu;

function transliterate(text: string) {
  return text
    .replace(/[Ͱ-Ͽἀ-῿]/g, (char) => char.normalize("NFD")[0])
    .replace(/ου|αυ|ευ|γγ|[Ͱ-ϿЀ-ӿ]/g, (char) => cyrillic[char] ?? greek[char] ?? char);
}

function words(title: string, lang: Lang) {
  const text = title
    .normalize("NFC")
    .replace(abbreviation, (initials) => initials.replace(/[. ]/g, ""))
    .replace(/\s*&\s*/g, (sign) => (sign === "&" ? "" : ` ${conjunctions[lang]} `))
    .toLowerCase();
  return transliterate(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[ßæœøđðłþı]/g, (letter) => letters[letter])
    .replace(/['’‘`´]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function withoutShortWords(list: string[], lang: Lang) {
  const kept = list.filter((word) => !shortWords[lang].has(word));
  return kept.length > 0 ? kept : list;
}

function shorten(slug: string, max: number | null) {
  if (max === null || slug.length <= max) return slug;
  const end = slug.slice(0, max + 1).lastIndexOf("-");
  return end > 0 ? slug.slice(0, end) : slug.slice(0, max);
}

export function slugify(title: string, options: SlugOptions) {
  const list = words(title, options.lang);
  return shorten((options.removeShort ? withoutShortWords(list, options.lang) : list).join("-"), options.maxLength);
}

export function slugLines(text: string, options: SlugOptions) {
  const lines = text.split(/\r\n|\r|\n/);
  while (lines.length > 0 && lines.at(-1)?.trim() === "") lines.pop();
  return lines.map((line) => ({ title: line.trim(), slug: slugify(line, options) }));
}

export function repeatedSlugs(slugs: string[]) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const slug of slugs) {
    if (slug && seen.has(slug)) repeated.add(slug);
    seen.add(slug);
  }
  return repeated;
}

export function numberRepeats(slugs: string[], maxLength: number | null) {
  const original = new Set(slugs);
  const used = new Set<string>();
  return slugs.map((slug) => {
    if (!slug || !used.has(slug)) {
      used.add(slug);
      return slug;
    }
    for (let number = 2; ; number++) {
      const suffix = `-${number}`;
      const room = maxLength === null ? slug.length : maxLength - suffix.length;
      const candidate = `${shorten(slug, Math.max(room, 1))}${suffix}`;
      if (!original.has(candidate) && !used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
  });
}

export function isLength(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= lengthRange.min && value <= lengthRange.max;
}
