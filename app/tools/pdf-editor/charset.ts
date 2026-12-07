const extras = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"].map((char) => char.codePointAt(0)));
const invisible = /[\p{Cc}\p{Cf}]/u;

function encodable(char: string) {
  const code = char.codePointAt(0) ?? 0;
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || extras.has(code);
}

function characters(text: string) {
  return [...text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ")].filter((char) => char === "\n" || !invisible.test(char));
}

export function winAnsiText(text: string) {
  return characters(text)
    .map((char) => (char === "\n" || encodable(char) ? char : "?"))
    .join("");
}

export function lostCharacters(texts: readonly string[]) {
  const lost = new Set<string>();
  for (const text of texts) for (const char of characters(text)) if (char !== "\n" && !encodable(char)) lost.add(char);
  return [...lost];
}
