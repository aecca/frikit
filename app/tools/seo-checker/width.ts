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
