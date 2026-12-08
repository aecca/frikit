import { choice, type Field, type Fields, flag, numberText } from "~/lib/link-state";
import { countries, type Country, type Direction, hasOptionalDays, readCount, readDate } from "./logic";

export const modes = ["between", "add"] as const;

export type Mode = (typeof modes)[number];

export const directions: readonly Direction[] = ["after", "before"];

export type LinkValues = {
  country: Country;
  mode: Mode;
  from: string;
  to: string;
  start: string;
  count: string;
  direction: Direction;
  saturdays: boolean;
  optional: boolean;
};

export const starting: Pick<LinkValues, "mode" | "count" | "direction" | "saturdays" | "optional"> = {
  mode: "between",
  count: "10",
  direction: "after",
  saturdays: false,
  optional: false,
};

const date: Field<string> = {
  write: (value) => (readDate(value) === "invalid" ? undefined : value),
  read: (text) => (readDate(text) === "invalid" ? undefined : text),
};

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  mode: choice(modes),
  from: date,
  to: date,
  start: date,
  count: numberText((text, locale) => {
    const count = readCount(text, locale);
    return typeof count === "number" ? count : null;
  }),
  direction: choice(directions),
  saturdays: flag,
  optional: flag,
};

export function linkValues(values: LinkValues): Partial<LinkValues> {
  const between = values.mode === "between";
  return {
    ...values,
    from: between ? values.from : undefined,
    to: between ? values.to : undefined,
    start: between ? undefined : values.start,
    count: between ? undefined : values.count,
    direction: between ? undefined : values.direction,
    optional: hasOptionalDays(values.country) ? values.optional : undefined,
  };
}
