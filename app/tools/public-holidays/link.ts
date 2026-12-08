import { choice, type Fields } from "~/lib/link-state";
import { countries, type Country, yearsOf } from "./logic";

export type LinkValues = { country: Country; year: string };

const years = [...new Set(countries.flatMap((country) => yearsOf(country)))].map(String);

export const linkFields: Fields<LinkValues> = { country: choice(countries), year: choice(years) };

export function shownYear(country: Country, picked: number | null, thisYear: number) {
  const options = yearsOf(country);
  return [picked, thisYear].find((option) => option !== null && options.includes(option)) ?? options[options.length - 1];
}
