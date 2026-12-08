import { choice, type Field, type Fields, isPlainNumber, plainNumber, shortText } from "~/lib/link-state";
import { evaluateMath } from "~/lib/math-eval";

export type Angle = "rad" | "deg";

export type Bounds = { xMin: number; xMax: number; yMin: number; yMax: number };

export type LinkValues = { angle: Angle; calc: string; f: string; g: string; h: string; view: Bounds; x0: string; a: string; b: string };

export const start: LinkValues = {
  angle: "rad",
  calc: "sqrt(144) + 2^5 - sin(pi/2)",
  f: "sin(x) + 0.25*x",
  g: "0.2*x^2 - 2",
  h: "",
  view: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 },
  x0: "1",
  a: "0",
  b: "3.1416",
};

function parses(expression: string, vars: Record<string, number>) {
  if (!expression.trim()) return true;
  try {
    evaluateMath(expression, { vars });
    return true;
  } catch {
    return false;
  }
}

const calculation = shortText(200, (text) => parses(text, {}));

const formula = shortText(200, (text) => parses(text, { x: 1 }));

const point: Field<string> = {
  write: (text) => {
    if (!text.trim()) return "";
    const value = Number(text);
    return Number.isFinite(value) ? plainNumber(value) : undefined;
  },
  read: (text) => (text === "" || isPlainNumber(text) ? text : undefined),
};

const view: Field<Bounds> = {
  write: ({ xMin, xMax, yMin, yMax }) => {
    const parts = [xMin, xMax, yMin, yMax].map(plainNumber);
    return parts.every((part) => part !== undefined) ? parts.join(",") : undefined;
  },
  read: (text) => {
    const parts = text.split(",");
    if (parts.length !== 4 || !parts.every(isPlainNumber)) return undefined;
    const [xMin, xMax, yMin, yMax] = parts.map(Number);
    return xMin < xMax && yMin < yMax ? { xMin, xMax, yMin, yMax } : undefined;
  },
};

export const linkFields: Fields<LinkValues> = {
  angle: choice<Angle>(["rad", "deg"]),
  calc: calculation,
  f: formula,
  g: formula,
  h: formula,
  view,
  x0: point,
  a: point,
  b: point,
};

export function valuesFrom(found: Partial<LinkValues>): LinkValues {
  return { ...start, ...found };
}
