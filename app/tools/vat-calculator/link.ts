import { choice, type Fields, numberText } from "~/lib/link-state";
import { countries, type Mode, readAmount, readRate, type Region } from "./logic";

export const modes: Mode[] = ["add", "remove"];

export type LinkValues = { mode: Mode; country: Region; amount: string; rate: string };

export const linkFields: Fields<LinkValues> = {
  mode: choice(modes),
  country: choice<Region>([...countries, "other"]),
  amount: numberText((text, locale) => {
    const amount = readAmount(text, locale);
    return amount.kind === "value" ? amount.value / 100 : null;
  }),
  rate: numberText((text, locale) => {
    const rate = readRate(text, locale);
    return rate.kind === "value" ? rate.value : null;
  }),
};
