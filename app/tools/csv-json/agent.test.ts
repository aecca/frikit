import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [toJson, toCsv] = agentTools("es");

describe("agentTools", () => {
  it("offers read-only tools with schemas", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["csv_to_json", "json_to_csv"]);
    for (const tool of agentTools("es")) {
      expect(tool.readOnly).toBe(true);
      expect(tool.input).toMatchObject({ type: "object", required: [expect.any(String)] });
    }
  });

  it("converts CSV to JSON data", () => {
    expect(toJson.run({ csv: "nombre;edad\nAna;31" }, new AbortController().signal)).toEqual({
      data: [{ nombre: "Ana", edad: 31 }],
      rows: 1,
      columns: 2,
      delimiter: ";",
      header: true,
    });
    expect(toJson.run({ csv: "a,1", header: false, numbers: false }, new AbortController().signal)).toMatchObject({
      data: [["a", "1"]],
      header: false,
    });
  });

  it("converts JSON text or data to CSV", () => {
    expect(toCsv.run({ json: '[{"a":1,"b":"x;y"}]', delimiter: ";" }, new AbortController().signal)).toEqual({
      csv: 'a;b\r\n1;"x;y"',
      rows: 1,
      columns: 2,
    });
    expect(toCsv.run({ json: { items: [{ id: 1 }] } }, new AbortController().signal)).toEqual({
      csv: "id\r\n1",
      rows: 1,
      columns: 1,
      list: "items",
    });
  });

  it("explains bad input", () => {
    const signal = new AbortController().signal;
    expect(toJson.run({}, signal)).toEqual({ error: "Pass the CSV text in csv, as a string." });
    expect(toJson.run({ csv: "a", delimiter: "x" }, signal)).toMatchObject({ error: expect.stringContaining("delimiter") });
    expect(toJson.run({ csv: "a", header: "yes" }, signal)).toMatchObject({ error: expect.stringContaining("header") });
    expect(toCsv.run({}, signal)).toMatchObject({ error: expect.stringContaining("json") });
    expect(toCsv.run({ json: "[1," }, signal)).toEqual({
      error: "The JSON is not valid. Line 1, column 1. This [ is never closed with a ].",
    });
    expect(toCsv.run({ json: 5 }, signal)).toMatchObject({ error: expect.stringContaining("list of objects") });
  });
});
