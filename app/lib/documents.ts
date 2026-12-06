export type DocumentProblem = "characters" | "length" | "format" | "prefix" | "date" | "repeated" | "checkDigit";

export type InvalidDocument = { valid: false; problem: DocumentProblem };

export function compact(value: string) {
  return value.replace(/[\s.\-/]/g, "").toUpperCase();
}
