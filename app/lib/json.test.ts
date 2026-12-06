import { describe, expect, it } from "vitest";
import { formatJson, type JsonError, locate } from "./json";

function problemOf(text: string) {
  const result = formatJson(text, "two");
  if (result.valid) throw new Error(`Expected an error for ${text}`);
  return result.error;
}

function expectProblem(text: string, expected: Partial<JsonError>) {
  expect(problemOf(text)).toMatchObject(expected);
}

describe("formatJson", () => {
  it("indents with two spaces, four spaces or tabs", () => {
    const text = '{"a":1,"b":[true,null],"c":{}}';
    expect(formatJson(text, "two")).toEqual({
      valid: true,
      text: '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ],\n  "c": {}\n}',
    });
    expect(formatJson(text, "four")).toEqual({
      valid: true,
      text: '{\n    "a": 1,\n    "b": [\n        true,\n        null\n    ],\n    "c": {}\n}',
    });
    expect(formatJson(text, "tab")).toEqual({
      valid: true,
      text: '{\n\t"a": 1,\n\t"b": [\n\t\ttrue,\n\t\tnull\n\t],\n\t"c": {}\n}',
    });
  });

  it("minifies", () => {
    expect(formatJson('{\n  "a" : [ 1 , 2 ],\n  "b" : { }\n}', "none")).toEqual({ valid: true, text: '{"a":[1,2],"b":{}}' });
  });

  it("keeps numbers, escapes and key order exactly as written", () => {
    const text = '{"id":12345678901234567890,"price":1.50,"big":1E+400,"b":1,"2":2,"name":"caf\\u00e9 \\"bueno\\""}';
    expect(formatJson(text, "none")).toEqual({ valid: true, text });
  });

  it("sorts keys at every level when asked, and only then", () => {
    const text = '{"b":{"z":1,"a":2},"a":[{"d":1,"c":2}],"B":0}';
    expect(formatJson(text, "none", true)).toEqual({ valid: true, text: '{"B":0,"a":[{"c":2,"d":1}],"b":{"a":2,"z":1}}' });
    expect(formatJson(text, "none")).toEqual({ valid: true, text });
  });

  it("sorts keys by their real text, escapes included", () => {
    expect(formatJson('{"\\u0062":1,"a":2}', "none", true)).toEqual({ valid: true, text: '{"a":2,"\\u0062":1}' });
  });

  it("accepts any JSON value at the top, and a byte order mark", () => {
    expect(formatJson(' "hola" ', "two")).toEqual({ valid: true, text: '"hola"' });
    expect(formatJson("-0.5e-3", "two")).toEqual({ valid: true, text: "-0.5e-3" });
    expect(formatJson("﻿[]", "two")).toEqual({ valid: true, text: "[]" });
  });

  it("handles deep nesting without running out of stack", () => {
    const depth = 20000;
    const result = formatJson("[".repeat(depth) + "]".repeat(depth), "none");
    expect(result.valid && result.text.length).toBe(depth * 2);
  });

  it("formats a few megabytes quickly", () => {
    const item = '{"id":1,"name":"Producto con tilde á","price":12.5,"tags":["a","b"],"active":true}';
    const text = `[${Array(40000).fill(item).join(",")}]`;
    const started = performance.now();
    const result = formatJson(text, "two", true);
    expect(result.valid).toBe(true);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("formatJson errors", () => {
  it("says nothing is there for blank text", () => {
    expectProblem("  \n ", { problem: "empty" });
  });

  it("points to the line and column", () => {
    expectProblem('{\n  "a": 1\n  "b": 2\n}', { problem: "missingComma", line: 3, column: 3, offset: 13, length: 3 });
  });

  it("counts columns in characters, not code units", () => {
    expectProblem('["😀" 1]', { problem: "missingComma", column: 6 });
  });

  it("finds unclosed brackets and strings where they open", () => {
    expectProblem('{\n  "a": [1, 2\n}', { problem: "wrongClose", closer: "]", openLine: 2, line: 3 });
    expectProblem('{"a": [1, 2]', { problem: "unclosed", closer: "}", offset: 0, line: 1 });
    expectProblem('[1, {"a": 1}', { problem: "unclosed", closer: "]", offset: 0 });
    expectProblem('{"a": "hola}', { problem: "unclosedString", offset: 6 });
    expectProblem('{"a": ', { problem: "unclosed", closer: "}" });
  });

  it("explains trailing and missing commas", () => {
    expectProblem("[1, 2, ]", { problem: "trailingComma", offset: 5 });
    expectProblem('{"a": 1,}', { problem: "trailingComma", offset: 7 });
    expectProblem("[1 2]", { problem: "missingComma", offset: 3, length: 1 });
    expectProblem("[1 true]", { problem: "missingComma", offset: 3, length: 4 });
    expectProblem("[1,,2]", { problem: "missingValue", offset: 3 });
    expectProblem("[1; 2]", { problem: "expectedComma", found: ";", closer: "]" });
  });

  it("explains object mistakes", () => {
    expectProblem('{"a" 1}', { problem: "missingColon", offset: 5 });
    expectProblem('{"a": }', { problem: "missingValue", offset: 6 });
    expectProblem("{nombre: 1}", { problem: "unquotedKey", found: "nombre", length: 6 });
    expectProblem("{'a': 1}", { problem: "singleQuotes", offset: 1 });
    expectProblem('{"a": “b”}', { problem: "curlyQuotes", offset: 6 });
    expectProblem("{,}", { problem: "expectedKey", found: "," });
  });

  it("spots a decimal comma, but not a list", () => {
    expectProblem('{"precio": 1,5}', { problem: "decimalComma", offset: 12 });
    expect(formatJson("[1,5]", "none")).toEqual({ valid: true, text: "[1,5]" });
    expectProblem('{"a": 1, 2: 3}', { problem: "unquotedKey", found: "2" });
  });

  it("explains values that do not exist in JSON", () => {
    expectProblem('{"a": undefined}', { problem: "word", found: "undefined", length: 9 });
    expectProblem("[True]", { problem: "word", found: "True" });
    expectProblem("[NaN]", { problem: "word", found: "NaN" });
    expectProblem("[01]", { problem: "number", length: 2 });
    expectProblem("[1.]", { problem: "number" });
    expectProblem("[.5]", { problem: "number" });
    expectProblem("[+1]", { problem: "number" });
    expectProblem("[-Infinity]", { problem: "number", length: 9 });
    expectProblem("[0x1F]", { problem: "number" });
  });

  it("explains bad text inside strings", () => {
    expectProblem('["a\\x"]', { problem: "escape", offset: 3, length: 2 });
    expectProblem('["\\u12"]', { problem: "escape" });
    expectProblem('["a\nb"]', { problem: "lineBreak", line: 1, column: 4 });
    expectProblem('["a\tb"]', { problem: "control", offset: 3 });
  });

  it("explains comments, invisible spaces and leftovers", () => {
    expectProblem('{"a": 1 // nota\n}', { problem: "comment", offset: 8, length: 2 });
    expectProblem("/* nota */ {}", { problem: "comment", offset: 0 });
    expectProblem('{"a": 1}', { problem: "invisible", offset: 5 });
    expectProblem('{"a": 1}​', { problem: "invisible" });
    expectProblem('{"a": 1} {"b": 2}', { problem: "extra", offset: 9 });
    expectProblem("[1]]", { problem: "extra", offset: 3 });
  });

  it("explains a stray closing bracket", () => {
    expectProblem("}", { problem: "expectedValue", found: "}" });
    expectProblem("[}", { problem: "wrongClose", closer: "]" });
  });
});

describe("locate", () => {
  it("turns an offset into a line and a column", () => {
    expect(locate("ab\ncd", 0)).toEqual({ line: 1, column: 1 });
    expect(locate("ab\ncd", 4)).toEqual({ line: 2, column: 2 });
  });
});
