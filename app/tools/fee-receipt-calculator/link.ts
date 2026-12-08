import { amountField } from "~/components/pay-result";
import { choice, type Fields, flag } from "~/lib/link-state";
import type { Direction } from "./logic";

export const directions: Direction[] = ["gross", "net"];

export type LinkValues = { direction: Direction; amount: string; suspended: boolean };

export const linkFields: Fields<LinkValues> = { direction: choice(directions), amount: amountField, suspended: flag };
