import type { Fields } from "~/lib/link-state";
import { readRoman } from "./logic";

export type LinkValues = { value: string };

export const start: LinkValues = { value: "1994" };

function canonical(text: string, locale: string) {
  const reading = readRoman(text, locale);
  if (reading.kind === "empty") return "";
  if (reading.kind === "number") return String(reading.value);
  if (reading.kind === "roman") return reading.roman;
  return undefined;
}

export const linkFields: Fields<LinkValues> = {
  value: {
    write: canonical,
    read: (text, locale) => (canonical(text, locale) === text ? text : undefined),
  },
};
