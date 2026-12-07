const asciiWidths = (
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 " +
  "1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 " +
  "333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584"
)
  .split(" ")
  .map(Number);

const otherWidths: Record<string, number> = {
  "—": 1000,
  "–": 556,
  "…": 1000,
  "«": 556,
  "»": 556,
  "“": 333,
  "”": 333,
  "‘": 222,
  "’": 222,
  "•": 350,
  "·": 278,
  "¿": 611,
  "¡": 333,
  ß: 611,
  "€": 556,
  "©": 737,
  "®": 737,
  "™": 1000,
  "°": 400,
};

function charWidth(char: string) {
  const known = otherWidths[char];
  if (known !== undefined) return known;
  const base = char.normalize("NFD").charCodeAt(0);
  if (base >= 32 && base <= 126) return asciiWidths[base - 32];
  return base >= 0x2e80 ? 1000 : 556;
}

export function textWidth(text: string, size: number) {
  let total = 0;
  for (const char of text) total += charWidth(char);
  return Math.round((total / 1000) * size);
}

export type SerpPart = "title" | "description";

export type SerpStatus = "empty" | "short" | "good" | "long";

export type SerpFit = { text: string; chars: number; pixels: number; status: SerpStatus; shown: string };

export const serpRules = {
  title: { size: 20, pixels: 600, shortChars: 30 },
  description: { size: 14, pixels: 920, shortChars: 70 },
} satisfies Record<SerpPart, { size: number; pixels: number; shortChars: number }>;

export const serpEllipsis = " ...";

function visiblePart(text: string, size: number, limit: number) {
  const room = limit - textWidth(serpEllipsis, size);
  let shown = "";
  for (const word of text.split(" ")) {
    const next = shown ? `${shown} ${word}` : word;
    if (textWidth(next, size) > room) break;
    shown = next;
  }
  if (!shown) {
    for (const char of text) {
      if (textWidth(shown + char, size) > room) break;
      shown += char;
    }
  }
  return `${shown}${serpEllipsis}`;
}

export function serpFit(part: SerpPart, raw: string): SerpFit {
  const text = raw.replace(/\s+/g, " ").trim();
  const rule = serpRules[part];
  const chars = [...text].length;
  const pixels = textWidth(text, rule.size);
  if (!text) return { text, chars, pixels, status: "empty", shown: "" };
  if (pixels > rule.pixels) return { text, chars, pixels, status: "long", shown: visiblePart(text, rule.size, rule.pixels) };
  return { text, chars, pixels, status: chars < rule.shortChars ? "short" : "good", shown: text };
}
