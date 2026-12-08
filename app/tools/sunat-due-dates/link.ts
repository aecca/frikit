import { choice, type Fields, flag } from "~/lib/link-state";
import { periodYears } from "./logic";

export const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export type LinkValues = { digit: string; good: boolean; year: string };

export const linkFields: Fields<LinkValues> = {
  digit: choice(digits),
  good: flag,
  year: choice(periodYears().map(String)),
};
