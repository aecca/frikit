import type { JsonSchema } from "../contract";

export const text = { type: "string" };
export const number = { type: "number" };
export const whole = { type: "integer" };
export const date = { type: "string", format: "date" };
export const flag = { type: "boolean" };

export function object(properties: Record<string, JsonSchema>, optional: readonly string[] = []): JsonSchema {
  return { type: "object", properties, required: Object.keys(properties).filter((key) => !optional.includes(key)) };
}

export function list(items: JsonSchema): JsonSchema {
  return { type: "array", items };
}

export function nullable(schema: JsonSchema): JsonSchema {
  return { anyOf: [schema, { type: "null" }] };
}
