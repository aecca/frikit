export type CaseMode = "upper" | "lower" | "sentence" | "words";

export const caseModes: CaseMode[] = ["upper", "lower", "sentence", "words"];

function capitalize(letter: string, locale: string) {
  return letter.toLocaleUpperCase(locale);
}

export function convertCase(text: string, mode: CaseMode, locale: string) {
  if (mode === "upper") return text.toLocaleUpperCase(locale);
  const lower = text.toLocaleLowerCase(locale);
  if (mode === "lower") return lower;
  if (mode === "sentence") {
    return lower.replace(
      /(^|[.!?…]\s+|\n\s*)([¿¡"'«“(\[]*)(\p{L})/gu,
      (_, start: string, opening: string, letter: string) => start + opening + capitalize(letter, locale),
    );
  }
  return lower.replace(
    /(^|[\s"'«“(\[¿¡/])(\p{L})/gu,
    (_, start: string, letter: string) => start + capitalize(letter, locale),
  );
}
