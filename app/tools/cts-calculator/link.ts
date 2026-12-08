import { amountField } from "~/components/pay-result";
import { type Pay, payLinkFields } from "~/components/peru-pay";
import { day, type Fields } from "~/lib/link-state";

export type LinkValues = { period: string } & Pay & { gratification: string };

export const linkFields: Fields<LinkValues> = { period: day, ...payLinkFields, gratification: amountField };
