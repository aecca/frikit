import { type Fields, numberText } from "~/lib/link-state";

export type Pair = { a: string; b: string };

export type Pairs = { first: Pair; second: Pair; third: Pair };

export type LinkValues = { pct: string; of: string; part: string; total: string; from: string; to: string };

export const startingPairs: Pairs = { first: { a: "15", b: "200" }, second: { a: "30", b: "200" }, third: { a: "200", b: "250" } };

export const linkFields: Fields<LinkValues> = {
  pct: numberText(),
  of: numberText(),
  part: numberText(),
  total: numberText(),
  from: numberText(),
  to: numberText(),
};

export function linkValues({ first, second, third }: Pairs): LinkValues {
  return { pct: first.a, of: first.b, part: second.a, total: second.b, from: third.a, to: third.b };
}

export function pairsFrom(found: Partial<LinkValues>): Pairs {
  const { first, second, third } = startingPairs;
  return {
    first: { a: found.pct ?? first.a, b: found.of ?? first.b },
    second: { a: found.part ?? second.a, b: found.total ?? second.b },
    third: { a: found.from ?? third.a, b: found.to ?? third.b },
  };
}
