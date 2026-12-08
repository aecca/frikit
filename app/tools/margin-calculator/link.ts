import { choice, type Fields, numberText } from "~/lib/link-state";

export type Tab = "pricing" | "breakeven";

export type Goal = "price" | "margin";

export type LinkValues = {
  tab: Tab;
  cost: string;
  pack: string;
  commission: string;
  fee: string;
  tax: string;
  goal: Goal;
  margin: string;
  price: string;
  fixed: string;
  unitprice: string;
  unitcost: string;
};

export const start: LinkValues = {
  tab: "pricing",
  cost: "45",
  pack: "5",
  commission: "3.9",
  fee: "0.30",
  tax: "18",
  goal: "price",
  margin: "30",
  price: "90.76",
  fixed: "12000",
  unitprice: "120",
  unitcost: "65",
};

export const linkFields: Fields<LinkValues> = {
  tab: choice<Tab>(["pricing", "breakeven"]),
  cost: numberText(),
  pack: numberText(),
  commission: numberText(),
  fee: numberText(),
  tax: numberText(),
  goal: choice<Goal>(["price", "margin"]),
  margin: numberText(),
  price: numberText(),
  fixed: numberText(),
  unitprice: numberText(),
  unitcost: numberText(),
};

export function linkValues(values: LinkValues): Partial<LinkValues> {
  if (values.tab === "breakeven") {
    return { tab: values.tab, fixed: values.fixed, unitprice: values.unitprice, unitcost: values.unitcost };
  }
  return {
    tab: values.tab,
    cost: values.cost,
    pack: values.pack,
    commission: values.commission,
    fee: values.fee,
    tax: values.tax,
    goal: values.goal,
    margin: values.goal === "price" ? values.margin : undefined,
    price: values.goal === "margin" ? values.price : undefined,
  };
}

export function valuesFrom(found: Partial<LinkValues>): LinkValues {
  return { ...start, ...found };
}
