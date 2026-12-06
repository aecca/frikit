import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { convert, magnitudes, type Unit, units, unitsOf } from "./logic";

const allUnits = magnitudes.flatMap(unitsOf);

const hints: Partial<Record<Unit, string>> = {
  in: "inches",
  ft: "feet",
  yd: "yards",
  mi: "miles",
  t: "metric tons",
  oz: "ounces",
  lb: "pounds",
  c: "Celsius",
  f: "Fahrenheit",
  k: "Kelvin",
  m3: "cubic meters",
  gal: "US gallons",
  floz: "US fluid ounces",
  ha: "hectares",
  ft2: "square feet",
  kmh: "kilometers per hour",
  ms: "meters per second",
  mph: "miles per hour",
  kn: "knots",
};

const unitList = magnitudes
  .map((magnitude) => `${magnitude}: ${unitsOf(magnitude).map((unit) => (hints[unit] ? `${unit} (${hints[unit]})` : unit)).join(", ")}`)
  .join("; ");

function isUnit(value: unknown): value is Unit {
  return allUnits.some((unit) => unit === value);
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "convert_units",
      description: `Converts a measurement from one unit to another of the same kind, like this page: length, weight, temperature, volume, area or speed. The units, by kind, are ${unitList}. Returns value, the converted number.`,
      input: {
        type: "object",
        properties: {
          value: { type: "number", description: "The amount to convert." },
          from: { type: "string", enum: allUnits, description: "The unit the value is in." },
          to: { type: "string", enum: allUnits, description: "The unit to convert to, of the same kind." },
        },
        required: ["value", "from", "to"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.value !== "number" || !Number.isFinite(input.value)) {
          return { error: "Send value as a number, like 12 or -3.5." };
        }
        if (!isUnit(input.from) || !isUnit(input.to)) {
          return { error: `Choose from and to among these units: ${unitList}.` };
        }
        const from = units[input.from].magnitude;
        const to = units[input.to].magnitude;
        if (from !== to) {
          return { error: `${input.from} measures ${from} and ${input.to} measures ${to}: choose two units of the same kind.` };
        }
        return { value: Number(convert(input.value, input.from, input.to).toPrecision(12)) };
      },
    },
  ];
}
