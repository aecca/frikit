import { type Pay, payLinkFields } from "~/components/peru-pay";
import { choice, day, type Fields } from "~/lib/link-state";
import type { Health } from "~/lib/peru-labor";

export const healths: Health[] = ["essalud", "eps"];

export type LinkValues = { period: string } & Pay & { health: Health };

export const linkFields: Fields<LinkValues> = { period: day, ...payLinkFields, health: choice(healths) };
