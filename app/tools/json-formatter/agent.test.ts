import { describe, expect, it } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const tools = agentTools("es", es);
const tool = (name: string) => {
  const found = tools.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Missing ${name}`);
  return (input: Record<string, unknown>) => found.run(input, new AbortController().signal);
};

describe("json-formatter agent tools", () => {
  it("registers read-only tools with an input schema", () => {
    expect(tools.map((candidate) => candidate.name)).toEqual(["format_json", "minify_json"]);
    for (const candidate of tools) {
      expect(candidate.readOnly).toBe(true);
      expect(candidate.input).toMatchObject({ type: "object", required: ["json"] });
    }
  });

  it("formats with the chosen indentation and sorts keys on request", () => {
    expect(tool("format_json")({ json: '{"b":1,"a":[1]}' })).toEqual({ valid: true, json: '{\n  "b": 1,\n  "a": [\n    1\n  ]\n}' });
    expect(tool("format_json")({ json: '{"b":1,"a":2}', indent: "tab", sort_keys: true })).toEqual({
      valid: true,
      json: '{\n\t"a": 2,\n\t"b": 1\n}',
    });
    expect(tool("format_json")({ json: "[1]", indent: 4 })).toEqual({ valid: true, json: "[\n    1\n]" });
  });

  it("minifies", () => {
    expect(tool("minify_json")({ json: '{ "a" : [ 1, 2 ] }' })).toEqual({ valid: true, json: '{"a":[1,2]}' });
  });

  it("explains invalid JSON in the page's language", () => {
    expect(tool("format_json")({ json: '{\n  "a": 1\n  "b": 2\n}' })).toEqual({
      valid: false,
      line: 3,
      column: 3,
      problem: "missingComma",
      message: "Línea 3, columna 3. Falta una coma antes de esto.",
    });
    expect(agentTools("en", en)[1].run({ json: "{'a': 1}" }, new AbortController().signal)).toMatchObject({
      message: "Line 1, column 2. JSON uses double quotes (\"), not single quotes (').",
    });
  });

  it("returns an error for bad arguments instead of throwing", () => {
    expect(tool("format_json")({})).toEqual({ error: "Pass the JSON text in json, as a string." });
    expect(tool("format_json")({ json: "[]", indent: 3 })).toEqual({ error: 'Set indent to 2, 4 or "tab", or leave it out.' });
  });
});
