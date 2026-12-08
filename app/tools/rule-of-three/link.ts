import { choice, type Fields, numberText } from "~/lib/link-state";
import type { Mode } from "./logic";

export type Values = { a: string; b: string; c: string };

export type LinkValues = { mode: Mode } & Values;

export const start: LinkValues = { mode: "direct", a: "3", b: "12", c: "5" };

export const linkFields: Fields<LinkValues> = {
  mode: choice<Mode>(["direct", "inverse"]),
  a: numberText(),
  b: numberText(),
  c: numberText(),
};

export function valuesFrom(found: Partial<LinkValues>): LinkValues {
  return { ...start, ...found };
}
