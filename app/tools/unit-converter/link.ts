import { choice, type Fields, numberText } from "~/lib/link-state";
import { examples, type Magnitude, magnitudes, type Unit, unitsOf } from "./logic";

export type Side = "from" | "to";

export type Pair = { from: Unit; to: Unit; source: Side; text: string };

export type LinkValues = { kind: Magnitude; from: Unit; to: Unit; value: string; side: Side };

export function startingPair(magnitude: Magnitude): Pair {
  const { from, to, value } = examples[magnitude];
  return { from, to, source: "from", text: String(value) };
}

const allUnits = magnitudes.flatMap((magnitude) => unitsOf(magnitude));

export const linkFields: Fields<LinkValues> = {
  kind: choice(magnitudes),
  from: choice(allUnits),
  to: choice(allUnits),
  value: numberText(),
  side: choice<Side>(["from", "to"]),
};

export function linkValues(magnitude: Magnitude, pair: Pair): LinkValues {
  return { kind: magnitude, from: pair.from, to: pair.to, value: pair.text, side: pair.source };
}

export function pairFrom(found: Partial<LinkValues>, magnitude: Magnitude): Pair {
  const starting = startingPair(magnitude);
  const options = unitsOf(magnitude);
  const { from, to } = found;
  const units =
    from !== undefined && to !== undefined && from !== to && options.includes(from) && options.includes(to) ? { from, to } : starting;
  return { from: units.from, to: units.to, source: found.side ?? starting.source, text: found.value ?? starting.text };
}
